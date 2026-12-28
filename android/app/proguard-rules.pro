# Le moteur crée ces objets depuis son code natif. zxing a déjà ses règles.
-keep class ai.onnxruntime.** { *; }
# Exclue du build : l'application ne s'en sert pas.
-dontwarn androidx.camera.core.**
