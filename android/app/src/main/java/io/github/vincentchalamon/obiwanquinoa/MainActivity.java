package io.github.vincentchalamon.obiwanquinoa;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(TimersPlugin.class);
        registerPlugin(PrintPlugin.class);
        // Android recrée l'écran avec l'ancien intent : la notification touchée a déjà été suivie.
        if (savedInstanceState != null) getIntent().removeExtra("recipeId");
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        TimerReceiver.createChannel(this);
    }
}
