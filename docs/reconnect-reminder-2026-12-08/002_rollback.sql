select cron.unschedule('run-reconnect-reminders');
-- Keepalive: leave the corrected job, or pause it with:
-- select cron.alter_job((select jobid from cron.job where jobname='fcm-keepalive-job'), active := false);
