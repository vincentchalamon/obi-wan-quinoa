package io.github.vincentchalamon.obiwanquinoa;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(TimersPlugin.class);
        registerPlugin(PrintPlugin.class);
        registerPlugin(SharePlugin.class);
        registerPlugin(VoicePlugin.class);
        registerPlugin(WebPagePlugin.class);
        registerPlugin(FridgePlugin.class);
        registerPlugin(BackupPlugin.class);
        registerPlugin(DictationPlugin.class);
        registerPlugin(ShortcutsPlugin.class);
        // Android recrée l'écran avec l'ancien intent : la notification, le partage ou le raccourci a déjà été suivi.
        if (savedInstanceState != null) {
            getIntent().removeExtra("recipeId");
            getIntent().removeExtra(Intent.EXTRA_TEXT);
            getIntent().removeExtra(ShortcutsPlugin.EXTRA);
        }
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        TimerReceiver.createChannel(this);
    }
}
