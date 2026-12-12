package `in`.subhone.medistore

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import `in`.subhone.medistore.data.ApiClient
import `in`.subhone.medistore.data.OfferNotificationItem
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

object OfferNotificationManager {
    private const val CHANNEL_ID = "subhone_offers_deals"
    private const val PREFS_NAME = "subhone_offer_prefs"
    private const val KEY_SEEN_IDS = "seen_offer_ids"
    private const val SYNC_JOB_ID = 4091

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
            if (mgr.getNotificationChannel(CHANNEL_ID) == null) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "Offers & Deals",
                    NotificationManager.IMPORTANCE_HIGH,
                ).apply {
                    description = "New SubhOne pharmacy offers, flash deals, and promo codes"
                    enableVibration(true)
                }
                mgr.createNotificationChannel(channel)
            }
        }
    }

    fun getSeenIds(context: Context): Set<String> {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getStringSet(KEY_SEEN_IDS, emptySet())?.toSet() ?: emptySet()
    }

    fun markAllSeen(context: Context, offers: List<OfferNotificationItem>) {
        if (offers.isEmpty()) return
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val merged = (prefs.getStringSet(KEY_SEEN_IDS, emptySet())?.toMutableSet() ?: mutableSetOf())
        offers.forEach { merged.add(it.id) }
        prefs.edit().putStringSet(KEY_SEEN_IDS, merged).apply()
    }

    fun dispatchUnseenOffers(context: Context, offers: List<OfferNotificationItem>): Int {
        if (offers.isEmpty()) return 0
        ensureChannel(context)
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val seen = prefs.getStringSet(KEY_SEEN_IDS, emptySet())?.toMutableSet() ?: mutableSetOf()
        val unseen = offers.filter { !seen.contains(it.id) }
        if (unseen.isEmpty()) return 0

        val canPost = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

        if (canPost) {
            unseen.take(3).forEach { offer ->
                showSystemNotification(context, offer)
            }
        }

        // Only mark seen if we actually had permission or notified; if denied we still record so we don't loop infinitely
        unseen.forEach { seen.add(it.id) }
        prefs.edit().putStringSet(KEY_SEEN_IDS, seen).apply()
        return unseen.size
    }

    private fun showSystemNotification(context: Context, offer: OfferNotificationItem) {
        val tapIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            offer.promoCode?.let { putExtra("offer_promo_code", it) }
            offer.category?.let { putExtra("offer_category", it) }
        }
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val pendingIntent = PendingIntent.getActivity(context, offer.id.hashCode(), tapIntent, flags)

        val fullText = buildString {
            append(offer.body)
            if (!offer.promoCode.isNullOrBlank()) {
                append("\nUse Promo Code: ${offer.promoCode}")
            }
        }
        val largeIcon = runCatching {
            BitmapFactory.decodeResource(context.resources, R.drawable.subhone_logo)
        }.getOrNull()

        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(offer.title)
            .setContentText(offer.body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(fullText))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)

        if (largeIcon != null) {
            builder.setLargeIcon(largeIcon)
        }
        if (!offer.badge.isNullOrBlank()) {
            builder.setSubText(offer.badge)
        }

        runCatching {
            NotificationManagerCompat.from(context).notify(offer.id.hashCode(), builder.build())
        }
    }

    fun scheduleBackgroundSync(context: Context) {
        val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler ?: return
        val existing = scheduler.allPendingJobs.any { it.id == SYNC_JOB_ID }
        if (existing) return

        val component = ComponentName(context, OfferSyncJobService::class.java)
        val jobInfo = JobInfo.Builder(SYNC_JOB_ID, component)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPeriodic(15 * 60 * 1000L)
            .build()
        runCatching { scheduler.schedule(jobInfo) }
    }
}

class OfferSyncJobService : JobService() {
    private val jobScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onStartJob(params: JobParameters?): Boolean {
        jobScope.launch {
            runCatching {
                val api = ApiClient(applicationContext)
                val offers = api.getOfferNotifications("ALL")
                OfferNotificationManager.dispatchUnseenOffers(applicationContext, offers)
            }
            jobFinished(params, false)
        }
        return true
    }

    override fun onStopJob(params: JobParameters?): Boolean {
        jobScope.cancel()
        return true
    }
}
