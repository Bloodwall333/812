package app.oitodoze.app812;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;
import java.time.LocalDate;
import org.json.JSONArray;

public final class TrainingWidget extends AppWidgetProvider {
    private static final String STORAGE="training-widget";
    public static void save(Context context, JSONArray titles, int streak) {
        SharedPreferences.Editor e=context.getSharedPreferences(STORAGE, Context.MODE_PRIVATE).edit();
        for(int i=0;i<7;i++) e.putString("day"+i,titles.optString(i,""));
        e.putInt("streak",streak).putLong("date",LocalDate.now().toEpochDay()).apply();
        AppWidgetManager manager=AppWidgetManager.getInstance(context);
        int[] ids=manager.getAppWidgetIds(new ComponentName(context, TrainingWidget.class));
        if(ids.length>0)new TrainingWidget().onUpdate(context,manager,ids);
    }
    @Override public void onUpdate(Context context,AppWidgetManager manager,int[] ids) {
        SharedPreferences prefs=context.getSharedPreferences(STORAGE,Context.MODE_PRIVATE);
        LocalDate now=LocalDate.now();
        int day=now.getDayOfWeek().getValue()-1;
        String title=prefs.getString("day"+day,"");
        int next=1;
        while(next<7&&!prefs.getString("day"+((day+next)%7),"").isEmpty())next++;
        int streak=now.toEpochDay()-prefs.getLong("date",0)>1?0:prefs.getInt("streak",0);
        String rest=title.isEmpty()?"Descanso hoje":next==1?"Descanso amanhã":"Descanso em "+next+" dias";
        Intent link=new Intent(Intent.ACTION_VIEW,Uri.parse("app812://rotina"),context,MainActivity.class);
        PendingIntent launch=PendingIntent.getActivity(context,812,link,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        for(int id:ids){
            RemoteViews view=new RemoteViews(context.getPackageName(),R.layout.training_widget);
            view.setTextViewText(R.id.workout_title,title.isEmpty()?"Recuperação":title);
            view.setTextViewText(R.id.workout_detail,streak+(streak==1?" dia":" dias")+" · "+rest);
            view.setOnClickPendingIntent(R.id.workout_widget,launch);
            manager.updateAppWidget(id,view);
        }
    }
}
