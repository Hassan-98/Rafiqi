/**
 * «حلقات العلم» in «يحتاج انتباهك» and «رفيقك اليومي» (pure logic: services/circlesNudge.ts).
 * Imported for its side effects by ./plugins.ts. Off with prefs.study.
 */
import { registerAttentionSource, registerCompanionSource } from '@/services/attention/registry';
import { circleActed, circleAttention, circleNudges } from '@/services/circlesNudge';
import { useNotificationStore } from '@/store/notificationStore';
import { useStudyStore } from '@/store/studyStore';

const circles = () => useStudyStore.getState().circles;

registerAttentionSource({ id: 'circles', collect: (ctx) => circleAttention(circles(), ctx.now.getTime()) });

registerCompanionSource({
  id: 'circles',
  nudges: (ctx) => (useNotificationStore.getState().smart?.study === false ? [] : circleNudges(circles(), ctx.now, ctx.timesOf)),
  acted: (slot, now) => circleActed(circles(), slot, now),
});
