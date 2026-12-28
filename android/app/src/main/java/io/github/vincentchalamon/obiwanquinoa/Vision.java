package io.github.vincentchalamon.obiwanquinoa;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtException;
import ai.onnxruntime.OrtSession;
import java.nio.FloatBuffer;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Trouve les produits d'une photo, les décrit et lit leur étiquette. Rien d'Android ici : se mesure aussi sur un PC.
 * Les seuils viennent d'essais sur 155 photos (src/fridge/README.md).
 */
final class Vision implements AutoCloseable {

    /** Pixels ARGB, ligne par ligne. */
    record Image(int[] pixels, int width, int height) {}

    record Box(int x, int y, int width, int height) {}

    /** `height` : hauteur du texte, en part de celle du produit. */
    record Line(String text, float height) {}

    /** Zone de texte, inclinée. */
    private record Area(double x, double y, double width, double height, double angle) {}

    /** Prépare une couleur pour un modèle. L'ordre est celui des trois valeurs : rouge, vert, bleu, ou l'inverse. */
    private record Scale(boolean isReversed, float[] mean, float[] deviation) {}

    private static final Scale RAW = new Scale(false, new float[] { 0, 0, 0 }, new float[] { 1, 1, 1 });
    private static final Scale CENTERED = new Scale(false, new float[] { .5f, .5f, .5f }, new float[] { .5f, .5f, .5f });
    private static final Scale TEXT = new Scale(
        true,
        new float[] { .406f, .456f, .485f },
        new float[] { .225f, .224f, .229f }
    );

    private static final int THREADS = 4;

    /** Sous ce seuil, ce n'est pas un objet. */
    private static final double LOWEST_SCORE = 0.18;
    /**
     * Ce que le modèle nomme et qui n'est jamais un produit : personne, chaussures, table, meuble, sac, bracelet,
     * caisse, serviette, évier, couteau, cuillère, horloge, produit de toilette, réfrigérateur, four. Un livre, si : c'est
     * ainsi qu'il voit une brique ou un paquet couverts de texte.
     */
    private static final Set<Integer> IGNORED = Set.of(1, 4, 10, 13, 14, 15, 19, 23, 70, 82, 85, 94, 95, 106, 134, 135);
    /** En dessous, l'image est floue. */
    private static final double LOWEST_SHARPNESS = 25;

    private static final double TEXT_SCORE = 0.3;
    private static final int MOST_LINES = 30;

    private final OrtEnvironment environment = OrtEnvironment.getEnvironment();
    private final OrtSession finder;
    private final OrtSession encoder;
    private final OrtSession textFinder;
    private final OrtSession textReader;
    private final String[] characters;

    /** `characters` : dans l'ordre des sorties de `textReader`. */
    Vision(String finder, String encoder, byte[] textFinder, byte[] textReader, String[] characters) throws OrtException {
        try (OrtSession.SessionOptions options = new OrtSession.SessionOptions()) {
            options.setIntraOpNumThreads(THREADS);
            this.finder = environment.createSession(finder, options);
            this.encoder = environment.createSession(encoder, options);
            this.textFinder = environment.createSession(textFinder, options);
            this.textReader = environment.createSession(textReader, options);
        }
        this.characters = characters;
    }

    @Override
    public void close() throws OrtException {
        finder.close();
        encoder.close();
        textFinder.close();
        textReader.close();
    }

    /** Un cadre par produit, le plus sûr d'abord. La photo entière si aucun ne se détache. */
    List<Box> findProducts(Image image) throws OrtException {
        List<Box> objects = findObjects(image);
        // Un fond flou n'est pas un produit, et ne doit pas faire paraître petits ceux qui sont nets.
        List<Box> sharp = new ArrayList<>();
        for (Box box : objects) if (measure(crop(image, box)).sharpness() >= LOWEST_SHARPNESS) sharp.add(box);
        List<Box> boxes = keepSubject(sharp.isEmpty() ? objects : sharp, image);
        return boxes.isEmpty() ? List.of(whole(image)) : boxes;
    }

    static Box whole(Image image) {
        return new Box(0, 0, image.width, image.height);
    }

    private List<Box> findObjects(Image image) throws OrtException {
        final int side = 640;
        float[] input = resize(image, side, side, RAW);
        float[][] kinds;
        float[][] places;
        try (OnnxTensor tensor = toTensor(input, side, side); OrtSession.Result result = run(finder, tensor)) {
            kinds = ((float[][][]) result.get("logits").get().getValue())[0];
            places = ((float[][][]) result.get("pred_boxes").get().getValue())[0];
        }
        int[] kind = new int[kinds.length];
        List<Integer> order = new ArrayList<>();
        for (int i = 0; i < kinds.length; i++) {
            kind[i] = findHighest(kinds[i]);
            order.add(i);
        }
        order.sort(Comparator.comparingDouble(i -> -kinds[i][kind[i]]));

        double all = getArea(whole(image));
        List<Box> found = new ArrayList<>();
        for (int i : order) {
            if (1 / (1 + Math.exp(-kinds[i][kind[i]])) < LOWEST_SCORE) break;
            if (IGNORED.contains(kind[i])) continue;
            Box box = toBox(places[i], image);
            double area = getArea(box);
            // Le produit remplit la photo : ce qu'on trouverait d'autre serait un dessin de l'emballage.
            if (area > 0.8 * all) {
                if (found.stream().noneMatch(other -> getArea(other) > 0.12 * all)) return List.of();
                continue;
            }
            if (area >= 0.004 * all && found.stream().noneMatch(other -> getOverlap(box, other) > 0.7)) found.add(box);
        }
        return found;
    }

    /** `place` : centre, largeur et hauteur, de 0 à 1. */
    private static Box toBox(float[] place, Image image) {
        int left = Math.max(0, Math.round((place[0] - place[2] / 2) * image.width));
        int top = Math.max(0, Math.round((place[1] - place[3] / 2) * image.height));
        int right = Math.min(image.width, Math.round((place[0] + place[2] / 2) * image.width));
        int bottom = Math.min(image.height, Math.round((place[1] + place[3] / 2) * image.height));
        return new Box(left, top, right - left, bottom - top);
    }

    /** Un produit pris de près : le décor derrière lui n'en est pas un autre. */
    private static List<Box> keepSubject(List<Box> boxes, Image image) {
        double all = getArea(whole(image));
        double largest = boxes.stream().mapToDouble(Vision::getArea).max().orElse(0);
        // De loin, un frigo montre plusieurs produits. Un ou deux petits cadres : un détail, pas un produit.
        if (largest < 0.12 * all) return boxes.size() > 2 ? boxes : List.of();
        double smallest = (largest > 0.25 * all ? 0.5 : 0.3) * largest;
        List<Box> kept = new ArrayList<>();
        for (Box box : boxes) if (getArea(box) >= smallest) kept.add(box);
        return kept;
    }

    private static double getArea(Box box) {
        return (double) box.width * box.height;
    }

    /** Surface commune, en part du plus petit des deux. */
    private static double getOverlap(Box a, Box b) {
        double width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        double height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
        return width <= 0 || height <= 0 ? 0 : (width * height) / Math.min(getArea(a), getArea(b));
    }

    /** Un peu plus large que le cadre. */
    static Image crop(Image image, Box box) {
        int marginX = Math.round(box.width * 0.04f);
        int marginY = Math.round(box.height * 0.04f);
        int left = Math.max(0, box.x - marginX);
        int top = Math.max(0, box.y - marginY);
        int width = Math.min(image.width, box.x + box.width + marginX) - left;
        int height = Math.min(image.height, box.y + box.height + marginY) - top;
        int[] pixels = new int[width * height];
        for (int y = 0; y < height; y++) {
            System.arraycopy(image.pixels, (top + y) * image.width + left, pixels, y * width, width);
        }
        return new Image(pixels, width, height);
    }

    /** 768 valeurs, d'une longueur de 1 : deux images qui se ressemblent ont des valeurs proches. */
    float[] describe(Image image) throws OrtException {
        final int side = 224;
        float[] input = resize(image, side, side, CENTERED);
        try (OnnxTensor tensor = toTensor(input, side, side); OrtSession.Result result = run(encoder, tensor)) {
            float[] vector = ((float[][]) result.get("pooler_output").get().getValue())[0];
            double squares = 0;
            for (float value : vector) squares += value * value;
            float length = (float) Math.sqrt(squares);
            for (int i = 0; i < vector.length; i++) vector[i] /= length;
            return vector;
        }
    }

    /** Les lignes écrites sur le produit, les plus hautes d'abord. */
    List<Line> read(Image image) throws OrtException {
        double scale = 1120.0 / Math.max(image.width, image.height);
        // Le modèle divise l'image par 32.
        int width = Math.max(1, (int) Math.round((image.width * scale) / 32)) * 32;
        int height = Math.max(1, (int) Math.round((image.height * scale) / 32)) * 32;
        float[] map = new float[width * height];
        float[] input = resize(image, width, height, TEXT);
        try (OnnxTensor tensor = toTensor(input, width, height); OrtSession.Result result = run(textFinder, tensor)) {
            ((OnnxTensor) result.get(0)).getFloatBuffer().get(map);
        }
        List<Area> areas = findAreas(map, width, height);
        areas.sort(Comparator.comparingDouble(area -> -Math.min(area.width, area.height)));
        List<Line> lines = new ArrayList<>();
        for (Area area : areas.subList(0, Math.min(MOST_LINES, areas.size()))) {
            Line line = readLine(image, area, (double) image.width / width, (double) image.height / height, height);
            if (line != null) lines.add(line);
        }
        return lines;
    }

    /** `map` : pour chaque point, la probabilité d'être dans un texte. */
    private static List<Area> findAreas(float[] map, int width, int height) {
        boolean[] seen = new boolean[map.length];
        List<Area> areas = new ArrayList<>();
        for (int start = 0; start < map.length; start++) {
            if (seen[start] || map[start] <= TEXT_SCORE) continue;
            // Ses deux bouts sur chaque ligne de points.
            Map<Integer, int[]> rows = new HashMap<>();
            ArrayDeque<Integer> next = new ArrayDeque<>();
            int count = 0;
            double sum = 0;
            next.push(start);
            seen[start] = true;
            while (!next.isEmpty()) {
                int point = next.pop();
                int x = point % width;
                int y = point / width;
                count++;
                sum += map[point];
                int[] row = rows.computeIfAbsent(y, key -> new int[] { x, x });
                row[0] = Math.min(row[0], x);
                row[1] = Math.max(row[1], x);
                for (int nearY = Math.max(0, y - 1); nearY <= Math.min(height - 1, y + 1); nearY++) {
                    for (int nearX = Math.max(0, x - 1); nearX <= Math.min(width - 1, x + 1); nearX++) {
                        int near = nearY * width + nearX;
                        if (seen[near] || map[near] <= TEXT_SCORE) continue;
                        seen[near] = true;
                        next.push(near);
                    }
                }
            }
            if (count < 12 || sum / count < 0.5) continue;
            Area area = enclose(rows);
            // Le modèle dessine le coeur du texte : on l'élargit.
            double grow = (area.width * area.height * 1.6) / (area.width + area.height);
            Area wider = new Area(area.x, area.y, area.width + grow, area.height + grow, area.angle);
            if (Math.min(wider.width, wider.height) >= 6) areas.add(wider);
        }
        return areas;
    }

    /** Le plus petit rectangle, à un degré près. */
    private static Area enclose(Map<Integer, int[]> rows) {
        Area best = null;
        for (int degrees = -45; degrees < 45; degrees++) {
            double angle = Math.toRadians(degrees);
            double cos = Math.cos(angle);
            double sin = Math.sin(angle);
            double left = Double.MAX_VALUE;
            double right = -Double.MAX_VALUE;
            double top = Double.MAX_VALUE;
            double bottom = -Double.MAX_VALUE;
            for (Map.Entry<Integer, int[]> row : rows.entrySet()) {
                for (int corner = 0; corner < 4; corner++) {
                    double x = corner % 2 == 0 ? row.getValue()[0] : row.getValue()[1] + 1;
                    double y = row.getKey() + corner / 2;
                    double across = x * cos + y * sin;
                    double down = y * cos - x * sin;
                    left = Math.min(left, across);
                    right = Math.max(right, across);
                    top = Math.min(top, down);
                    bottom = Math.max(bottom, down);
                }
            }
            double width = right - left;
            double height = bottom - top;
            if (best != null && width * height >= best.width * best.height) continue;
            double across = (left + right) / 2;
            double down = (top + bottom) / 2;
            best = new Area(across * cos - down * sin, across * sin + down * cos, width, height, angle);
        }
        return best;
    }

    /** `scaleX`, `scaleY` : de la zone à l'image. Rien si le texte est illisible. */
    private Line readLine(Image image, Area area, double scaleX, double scaleY, int mapHeight) throws OrtException {
        // Texte vertical : on penche la tête.
        boolean isVertical = area.height >= area.width * 1.5;
        double across = isVertical ? area.height : area.width;
        double down = isVertical ? area.width : area.height;
        double angle = isVertical ? area.angle - Math.PI / 2 : area.angle;
        double cos = Math.cos(angle);
        double sin = Math.sin(angle);
        final int height = 48;
        int width = Math.max(16, Math.min(1600, (int) Math.ceil((height * across) / down)));
        int size = width * height;
        // Un texte écrit gros est réduit : la moyenne de plusieurs points.
        int samples = Math.max(1, Math.min(4, (int) Math.round((down / height) * scaleX)));
        float[] input = new float[3 * size];
        float[] color = new float[3];
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                Arrays.fill(color, 0);
                for (int i = 0; i < samples * samples; i++) {
                    double u = ((x + ((i % samples) + 0.5) / samples) / width - 0.5) * across;
                    double v = ((y + ((i / samples) + 0.5) / samples) / height - 0.5) * down;
                    double pixelX = (area.x + u * cos - v * sin) * scaleX - 0.5;
                    double pixelY = (area.y + u * sin + v * cos) * scaleY - 0.5;
                    addColor(image, pixelX, pixelY, color);
                }
                // Bleu, vert, rouge, de -1 à 1.
                for (int channel = 0; channel < 3; channel++) {
                    input[channel * size + y * width + x] = color[2 - channel] / (samples * samples) / 127.5f - 1;
                }
            }
        }
        try (OnnxTensor tensor = toTensor(input, width, height); OrtSession.Result result = run(textReader, tensor)) {
            String text = decode(((float[][][]) result.get(0).getValue())[0]);
            return text.isBlank() ? null : new Line(text, (float) (down / mapHeight));
        }
    }

    /** Ajoute la couleur entre quatre pixels. */
    private static void addColor(Image image, double x, double y, float[] color) {
        int left = (int) Math.floor(x);
        int top = (int) Math.floor(y);
        for (int corner = 0; corner < 4; corner++) {
            int pixelX = left + (corner % 2);
            int pixelY = top + corner / 2;
            float part = (float) ((1 - Math.abs(x - pixelX)) * (1 - Math.abs(y - pixelY)));
            int row = Math.max(0, Math.min(image.height - 1, pixelY));
            int pixel = image.pixels[row * image.width + Math.max(0, Math.min(image.width - 1, pixelX))];
            color[0] += part * ((pixel >> 16) & 255);
            color[1] += part * ((pixel >> 8) & 255);
            color[2] += part * (pixel & 255);
        }
    }

    /** Un caractère par étape, 0 pour aucun. Le même deux fois de suite n'en est qu'un. Vide si c'est trop incertain. */
    private String decode(float[][] steps) {
        StringBuilder text = new StringBuilder();
        float sum = 0;
        int count = 0;
        int previous = 0;
        for (float[] step : steps) {
            int best = findHighest(step);
            if (best != 0 && best != previous) {
                text.append(best <= characters.length ? characters[best - 1] : " ");
                sum += step[best];
                count++;
            }
            previous = best;
        }
        return count > 0 && sum / count > 0.6 ? text.toString() : "";
    }

    private static int findHighest(float[] values) {
        int best = 0;
        for (int i = 1; i < values.length; i++) if (values[i] > values[best]) best = i;
        return best;
    }

    /** `light` : de 0 à 1. `sharpness` : le contraste entre pixels voisins, sur une image réduite. */
    record Quality(float light, double sharpness) {}

    static Quality measure(Image image) {
        final int width = 320;
        int height = Math.max(1, (width * image.height) / image.width);
        int size = width * height;
        // Le vert suffit.
        float[] green = Arrays.copyOfRange(resize(image, width, height, RAW), size, 2 * size);
        double light = 0;
        for (float value : green) light += value;
        double sum = 0;
        double squares = 0;
        for (int y = 1; y < height - 1; y++) {
            for (int x = 1; x < width - 1; x++) {
                int point = y * width + x;
                double around = green[point - 1] + green[point + 1] + green[point - width] + green[point + width];
                double contrast = 255 * (4 * green[point] - around);
                sum += contrast;
                squares += contrast * contrast;
            }
        }
        double count = Math.max(1, (width - 2.0) * (height - 2));
        double mean = sum / count;
        return new Quality((float) (light / size), squares / count - mean * mean);
    }

    private OnnxTensor toTensor(float[] values, int width, int height) throws OrtException {
        return OnnxTensor.createTensor(environment, FloatBuffer.wrap(values), new long[] { 1, 3, height, width });
    }

    private static OrtSession.Result run(OrtSession session, OnnxTensor tensor) throws OrtException {
        return session.run(Map.of(session.getInputNames().iterator().next(), tensor));
    }

    /** Réduit comme à l'entraînement des modèles (filtre triangle). Répond les trois couleurs, l'une après l'autre. */
    private static float[] resize(Image image, int width, int height, Scale scale) {
        Filter across = new Filter(image.width, width);
        Filter down = new Filter(image.height, height);
        int size = width * height;
        float[] result = new float[3 * size];
        float[] row = new float[3 * width];
        for (int source = 0; source < image.height; source++) {
            List<int[]> uses = down.uses.get(source);
            if (uses.isEmpty()) continue;
            for (int x = 0; x < width; x++) {
                float red = 0;
                float green = 0;
                float blue = 0;
                int pixelAt = source * image.width + across.first[x];
                for (float part : across.parts[x]) {
                    int pixel = image.pixels[pixelAt++];
                    red += part * ((pixel >> 16) & 255);
                    green += part * ((pixel >> 8) & 255);
                    blue += part * (pixel & 255);
                }
                row[x] = red;
                row[width + x] = green;
                row[2 * width + x] = blue;
            }
            for (int[] use : uses) {
                float part = down.parts[use[0]][use[1]];
                for (int channel = 0; channel < 3; channel++) {
                    int from = (scale.isReversed ? 2 - channel : channel) * width;
                    int to = channel * size + use[0] * width;
                    for (int x = 0; x < width; x++) result[to + x] += part * row[from + x];
                }
            }
        }
        for (int i = 0; i < result.length; i++) {
            result[i] = (result[i] / 255 - scale.mean[i / size]) / scale.deviation[i / size];
        }
        return result;
    }

    /** Ce que chaque point réduit prend aux points d'origine, dans un sens. */
    private static final class Filter {

        final int[] first;
        final float[][] parts;
        /** Pour chaque point d'origine : les points réduits qui le prennent, et à quel rang. */
        final List<List<int[]>> uses = new ArrayList<>();

        Filter(int from, int to) {
            double scale = (double) from / to;
            double reach = Math.max(1, scale);
            first = new int[to];
            parts = new float[to][];
            for (int i = 0; i < from; i++) uses.add(new ArrayList<>());
            for (int i = 0; i < to; i++) {
                double center = (i + 0.5) * scale;
                first[i] = Math.max(0, (int) Math.floor(center - reach));
                parts[i] = new float[Math.min(from, (int) Math.ceil(center + reach)) - first[i]];
                float sum = 0;
                for (int k = 0; k < parts[i].length; k++) {
                    parts[i][k] = (float) Math.max(0, 1 - Math.abs((first[i] + k + 0.5 - center) / reach));
                    sum += parts[i][k];
                    uses.get(first[i] + k).add(new int[] { i, k });
                }
                for (int k = 0; k < parts[i].length; k++) parts[i][k] /= sum;
            }
        }
    }
}
