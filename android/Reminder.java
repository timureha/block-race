package com.timureha.blockrace;

import android.app.*;
import android.content.*;
import java.util.Calendar;

public class Reminder extends BroadcastReceiver {
 static final String CHANNEL="game";
 static boolean allowed(Context c){
  NotificationManager n=c.getSystemService(NotificationManager.class);
  NotificationChannel channel=n.getNotificationChannel(CHANNEL);
  return n.areNotificationsEnabled() && (channel==null||channel.getImportance()!=0);
 }
 static void post(Context c,String key,String text){
  if(!allowed(c))return;
  NotificationManager n=c.getSystemService(NotificationManager.class);
  Intent open=new Intent(c,Game.class);
  Notification.Builder b=new Notification.Builder(c,CHANNEL).setSmallIcon(R.drawable.notice)
   .setContentTitle("Block Race").setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text))
   .setAutoCancel(true).setContentIntent(PendingIntent.getActivity(c,0,open,PendingIntent.FLAG_IMMUTABLE));
  if(key.startsWith("invite-")||key.startsWith("idle-"))b.setTimeoutAfter(30000);
  n.notify(key.hashCode(),b.build());
 }
 static void configure(Context c,boolean daily){
  c.getSharedPreferences("alerts",0).edit().putBoolean("daily",daily).apply();
  PendingIntent p=PendingIntent.getBroadcast(c,1,new Intent(c,Reminder.class),PendingIntent.FLAG_IMMUTABLE);
  AlarmManager am=c.getSystemService(AlarmManager.class);
  am.cancel(p);
  if(!daily)return;
  Calendar next=Calendar.getInstance();
  next.set(Calendar.HOUR_OF_DAY,18);next.set(Calendar.MINUTE,0);next.set(Calendar.SECOND,0);
  if(next.getTimeInMillis()<=System.currentTimeMillis())next.add(Calendar.DATE,1);
  am.set(AlarmManager.RTC_WAKEUP,next.getTimeInMillis(),p);
 }
 public void onReceive(Context c,Intent i){
  if(!c.getSharedPreferences("alerts",0).getBoolean("daily",false))return;
  if(i.getAction()==null)post(c,"daily","Испытание дня ждёт тебя. Попробуй попасть в таблицу лидеров!");
  configure(c,true);
 }
}
