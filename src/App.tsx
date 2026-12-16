import { useEffect, useMemo, useRef, useState, type TouchEvent as ReactTouchEvent } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import DatePicker from 'react-multi-date-picker';
import persian from 'react-date-object/calendars/persian';
import persian_fa from 'react-date-object/locales/persian_fa';
import { initializeApp, getApps, type FirebaseOptions } from 'firebase/app';
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';
import { Activity, Bell, BookOpen, Check, ChevronDown, Dumbbell, Flame, History, LogOut, Play, Plus, RotateCcw, ShieldCheck, Timer, Trophy, Users, X, Zap, Download, Smartphone } from 'lucide-react';

type Role = 'admin' | 'member';
type Member = { id: string; name: string; phone: string; role: Role };
type Entry = { id: string; user_id: string; date: string; reps: number; sets: number; note: string; exercise_type: string; session_id?: string | null; created_at?: string };
type PushType = { id: string; name: string; level: string; description: string; muscles: string; cue: string; warning: string; demo: string; videoId?: string; gif?: string };

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const supabase: SupabaseClient | null = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
const firebaseConfig: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? ''
};
const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;
const firebaseReady = Object.values(firebaseConfig).every(Boolean) && Boolean(vapidKey);
const firebaseApp = firebaseReady ? (getApps()[0] ?? initializeApp(firebaseConfig)) : null;

// Firebase requires an activated worker before PushManager.subscribe() can run.
async function waitForServiceWorkerActivation(registration: ServiceWorkerRegistration): Promise<void> {
  const worker = registration.active || registration.installing || registration.waiting;
  if (!worker) throw new Error('سرویس‌ورکر اعلان پیدا نشد. صفحه را تازه‌سازی کنید و دوباره تلاش کنید.');
  if (worker.state === 'activated') return;

  await new Promise<void>((resolve, reject) => {
    const onStateChange = () => {
      if (worker.state === 'activated') {
        worker.removeEventListener('statechange', onStateChange);
        resolve();
      } else if (worker.state === 'redundant') {
        worker.removeEventListener('statechange', onStateChange);
        reject(new Error('نصب سرویس‌ورکر اعلان ناموفق بود. صفحه را تازه‌سازی کنید.'));
      }
    };
    worker.addEventListener('statechange', onStateChange);
    onStateChange();
  });
}

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const fa = (value: string | number) => String(value).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
const formatPersianDate = (value: string) => new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Tehran'
}).format(new Date(value + 'T12:00:00+03:30'));
const latin = (value: string) => value.replace(/[۰-۹٠-٩]/g, d => String(d >= '۰' && d <= '۹' ? '۰۱۲۳۴۵۶۷۸۹'.indexOf(d) : '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
const normalizePhone = (value: string) => {
  let phone = latin(value).replace(/\D/g, '');
  if (phone.startsWith('0098')) phone = phone.slice(4);
  else if (phone.startsWith('98')) phone = phone.slice(2);
  if (phone.startsWith('0')) phone = phone.slice(1);
  return /^9\d{9}$/.test(phone) ? '+98' + phone : null;
};
const types: PushType[] = [
  { id: 'standard', name: 'شنا معمولی', level: 'متوسط', description: 'حرکت پایه با دست‌ها کمی بازتر از عرض شانه و بدن در یک خط مستقیم', muscles: 'سینه، پشت بازو و سرشانه', cue: 'شکم و باسن را منقبض نگه دار؛ آرنج‌ها حدود ۳۰ تا ۴۵ درجه از بدن فاصله داشته باشند', warning: 'کمر را گود نکن و سر را جلو نده', demo: 'https://www.ffocus.me/exercise/push-up', gif: 'https://www.strengthlog.com/wp-content/uploads/2020/02/Push-up.gif' },
  { id: 'incline', name: 'شنا شیب‌دار', level: 'مبتدی', description: 'دست‌ها روی سطح محکم و بلندتر از زمین قرار می‌گیرند تا فشار کمتر شود', muscles: 'سینه و پشت بازو', cue: 'از دیوار، میز یا نیمکت ثابت استفاده کن و بدن را صاف نگه دار', warning: 'از صندلی سبک یا سطح لغزنده استفاده نکن', demo: 'https://www.ffocus.me/exercise/incline-push-up', gif: 'https://www.strengthlog.com/wp-content/uploads/2021/03/incline-push-up-exercise-technique.gif' },
  { id: 'knee', name: 'شنا روی زانو', level: 'مبتدی', description: 'نسخه ساده‌تر شنا که زانوها روی زمین قرار می‌گیرند', muscles: 'سینه، پشت بازو و سرشانه', cue: 'از زانو تا سر یک خط مستقیم بساز و لگن را عقب نده', warning: 'اگر در مچ یا زانو درد داری، سطح نرم و مناسب انتخاب کن', demo: 'https://www.ffocus.me/exercise/push-up-wall', gif: 'https://www.strengthlog.com/wp-content/uploads/2020/02/Kneeling-push-ups.gif' },
  { id: 'wide', name: 'شنا دست باز', level: 'متوسط', description: 'دست‌ها کمی بیشتر از حالت معمول باز هستند', muscles: 'سینه و سرشانه جلویی', cue: 'دامنه حرکت را کنترل کن و شانه‌ها را از گوش دور نگه دار', warning: 'دست‌ها را بیش از حد باز نکن؛ ممکن است به شانه فشار بیاید', demo: 'https://www.youtube.com/watch?v=rr6eFNNDQdU', videoId: 'rr6eFNNDQdU' },
  { id: 'diamond', name: 'شنا الماسی', level: 'پیشرفته', description: 'شست و انگشت اشاره دو دست نزدیک هم و زیر مرکز سینه قرار می‌گیرند', muscles: 'پشت بازو و سینه', cue: 'آرنج‌ها را کنترل کن و فقط تا جایی پایین برو که مچ راحت است', warning: 'اگر مچ یا آرنج درد گرفت، دست‌ها را کمی بازتر بگذار', demo: 'https://www.ffocus.me/exercise/close-grip-push-up', gif: 'https://www.strengthlog.com/wp-content/uploads/2022/09/close-grip-push-up.gif' },
  { id: 'decline', name: 'شنا پا بالا', level: 'پیشرفته', description: 'پاها روی سطح ثابت قرار می‌گیرند و دست‌ها روی زمین هستند', muscles: 'بالاسینه و سرشانه', cue: 'ارتفاع کم را انتخاب کن و شکم را منقبض نگه دار', warning: 'با ارتفاع زیاد شروع نکن؛ فشار روی شانه بیشتر می‌شود', demo: 'https://www.ffocus.me/exercise/decline-push-up', gif: 'https://www.strengthlog.com/wp-content/uploads/2024/05/Decline-push-up.gif' },
  { id: 'pike', name: 'شنا پایک', level: 'پیشرفته', description: 'لگن بالا قرار می‌گیرد و بدن شکل V وارونه می‌سازد', muscles: 'سرشانه و پشت بازو', cue: 'سر را کنترل‌شده بین دست‌ها پایین ببر', warning: 'در صورت ناراحتی شانه دامنه را کم کن یا نسخه ساده‌تر انجام بده', demo: 'https://www.ffocus.me/exercise/exercise-ball-pike-push-up', gif: 'https://www.strengthlog.com/wp-content/uploads/2025/11/Pike-push-up.gif' },
  { id: 'archer', name: 'شنا کماندار', level: 'حرفه‌ای', description: 'در پایین رفتن، وزن بیشتر روی یک دست می‌افتد و دست دیگر باز می‌شود', muscles: 'سینه، پشت بازو و میان‌تنه', cue: 'ابتدا با دامنه کوتاه و جابه‌جایی آرام وزن تمرین کن', warning: 'تا وقتی شنا معمولی را با کنترل انجام نمی‌دهی سراغش نرو', demo: 'https://www.youtube.com/watch?v=8AoKggMjPkc', videoId: '8AoKggMjPkc' },
  { id: 'spiderman', name: 'شنا اسپایدرمن', level: 'پیشرفته', description: 'هنگام پایین رفتن، زانوی همان سمت به آرنج نزدیک می‌شود', muscles: 'سینه، میان‌تنه و مورب شکمی', cue: 'لگن را نچرخان و هر دو سمت را به یک اندازه تمرین بده', warning: 'حرکت را آهسته شروع کن تا تعادل حفظ شود', demo: 'https://www.youtube.com/watch?v=cOTYUt2v--0', videoId: 'cOTYUt2v--0' },
  { id: 'clap', name: 'شنا انفجاری', level: 'حرفه‌ای', description: 'با فشار سریع از زمین جدا می‌شوی؛ نوع دست‌زدنی فقط برای افراد آماده است', muscles: 'سینه، پشت بازو و توان انفجاری', cue: 'فرود را نرم و با آرنج کمی خم‌شده کنترل کن', warning: 'ریسک بالاتری دارد؛ در خستگی یا بدون تسلط بر شنا معمولی انجام نده', demo: 'https://www.ffocus.me/exercise/clap-push-up', gif: 'https://www.strengthlog.com/wp-content/uploads/2025/06/clap-push-up.gif' },
  { id: 'staggered', name: 'شنا دست نامتقارن', level: 'متوسط', description: 'یک دست کمی جلوتر از دست دیگر قرار می‌گیرد و در ست بعد جای دست‌ها عوض می‌شود', muscles: 'سینه و میان‌تنه', cue: 'تعداد تکرار دو سمت را برابر نگه دار', warning: 'اختلاف جای دست‌ها را کم نگه دار', demo: 'https://www.youtube.com/watch?v=miMPlHvDwxc', videoId: 'miMPlHvDwxc' },
  { id: 't-pushup', name: 'شنا چرخشی T', level: 'پیشرفته', description: 'پس از بالا آمدن، بدن به پهلو می‌چرخد و دست به سمت بالا باز می‌شود', muscles: 'سینه، سرشانه و عضلات مورب شکم', cue: 'چرخش را از میان‌تنه انجام بده و حرکت را کنترل کن', warning: 'اگر تعادل یا شانه آماده نیست، ابتدا حرکت پلانک پهلو را تمرین کن', demo: 'https://www.youtube.com/watch?v=YUb-dTQOwzg', videoId: 'YUb-dTQOwzg' }
];

function App() {
  const [current, setCurrent] = useState<Member | null>(() => supabase ? null : { id: 'local-user', name: 'دوست', phone: '', role: 'admin' });
  const [members, setMembers] = useState<Member[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [ready, setReady] = useState(!supabase);
  const [tab, setTab] = useState<'log' | 'workout' | 'history' | 'learn' | 'leaderboard' | 'profile' | 'members'>('log');
  const [workoutExercise, setWorkoutExercise] = useState('standard');
  const [workoutSets, setWorkoutSets] = useState(3);
  const [workoutReps, setWorkoutReps] = useState('15');
  const [restDuration, setRestDuration] = useState(90);
  const [completedSets, setCompletedSets] = useState(0);
  const [restRemaining, setRestRemaining] = useState(0);
  const [workoutStartedAt, setWorkoutStartedAt] = useState<number | null>(null);
  const [workoutNote, setWorkoutNote] = useState('');
  const [workoutSaving, setWorkoutSaving] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [reps, setReps] = useState('۳۰');
  const [exerciseType, setExerciseType] = useState('standard');
  const [entryDate, setEntryDate] = useState(today());
  const [note, setNote] = useState('');
  const [year, setYear] = useState(today().slice(0, 4));
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'reset' | 'recovery'>('signin');
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [emailVerificationStatus, setEmailVerificationStatus] = useState<'processing' | 'success' | 'error' | null>(() => {
    const query = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    if (query.has('error') || hash.has('error')) return 'error';
    if (query.has('code') || query.get('type') === 'signup' || hash.get('type') === 'signup' || hash.has('access_token')) return 'processing';
    return null;
  });
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');

  // Automatically dismiss in-app notifications after 10 seconds.
  useEffect(() => {
    if (!notice) return;
    const timeoutId = window.setTimeout(() => setNotice(''), 10_000);
    return () => window.clearTimeout(timeoutId);
  }, [notice]);
  const [selectedLearn, setSelectedLearn] = useState('standard');
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(() => window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [memberEditingId, setMemberEditingId] = useState<string | null>(null);
  const [memberEditingName, setMemberEditingName] = useState('');
  const [memberEditingPhone, setMemberEditingPhone] = useState('');

  const isAdmin = current?.role === 'admin';
  const swipeTabs = ['log', 'workout', 'history', 'leaderboard', 'learn', 'profile'] as const;
  const swipeTabLabels = ['ثبت سریع', 'تمرین', 'سوابق', 'رتبه‌بندی', 'آموزش', 'حساب من'];
  const visibleSwipeIndex = swipeTabs.indexOf(tab === 'members' ? 'profile' : tab);
  const nextSwipeLabel = visibleSwipeIndex < swipeTabLabels.length - 1 ? swipeTabLabels[visibleSwipeIndex + 1] : 'پایان بخش‌ها';
  const previousSwipeLabel = swipeTabLabels[Math.max(visibleSwipeIndex - 1, 0)];
  function handleSwipeStart(event: ReactTouchEvent<HTMLElement>) {
    if (!window.matchMedia('(max-width: 720px)').matches) return;
    const target = event.target;
    if (target instanceof Element && target.closest('input, textarea, select, button, a, .type-list, .recent-workouts-list, [data-no-swipe]')) {
      touchStartRef.current = null;
      return;
    }
    const touch = event.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }
  function handleSwipeEnd(event: ReactTouchEvent<HTMLElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || !window.matchMedia('(max-width: 720px)').matches) return;
    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaX) < 55 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return;
    const currentIndex = swipeTabs.indexOf(tab === 'members' ? 'profile' : tab);
    if (currentIndex < 0) return;
    const nextIndex = Math.max(0, Math.min(swipeTabs.length - 1, currentIndex + (deltaX > 0 ? 1 : -1)));
    if (nextIndex !== currentIndex) setTab(swipeTabs[nextIndex]);
  }
  const yearlyEntries = useMemo(() => entries.filter(item => item.date.startsWith(year)), [entries, year]);
  const leaderboard = useMemo(() => members.map(member => ({
    ...member,
    total: yearlyEntries.filter(item => item.user_id === member.id).reduce((sum, item) => sum + item.reps, 0)
  })).sort((a, b) => b.total - a.total), [members, yearlyEntries]);
  const currentMonth = today().slice(0, 7);
  const monthlyEntries = useMemo(() => entries.filter(item => item.date.startsWith(currentMonth)), [entries, currentMonth]);
  const monthlyLeaderboard = useMemo(() => members.map(member => ({
    ...member,
    total: monthlyEntries.filter(item => item.user_id === member.id).reduce((sum, item) => sum + item.reps, 0)
  })).sort((a, b) => b.total - a.total), [members, monthlyEntries]);
  const myEntries = entries.filter(item => item.user_id === current?.id);
  const myToday = myEntries.filter(item => item.date === today()).reduce((sum, item) => sum + item.reps, 0);
  const myYear = myEntries.filter(item => item.date.startsWith(year)).reduce((sum, item) => sum + item.reps, 0);
  const historyItems = useMemo(() => {
    const groups = new Map<string, { id: string; date: string; reps: number; sets: number; exercise_type: string; note: string; created_at: string; session_id: string | null }>();
    myEntries.forEach(entry => {
      const key = entry.session_id || `entry:${entry.id}`;
      const existing = groups.get(key);
      if (existing) { existing.reps += entry.reps; existing.sets += 1; }
      else groups.set(key, {
        id: key, date: entry.date, reps: entry.reps, sets: 1,
        exercise_type: entry.exercise_type, note: entry.note,
        created_at: entry.created_at || entry.date, session_id: entry.session_id || null
      });
    });
    return [...groups.values()].sort((a,b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
  }, [entries, current?.id]);
  const bestSession = historyItems.reduce((best,item) => !best || item.reps > best.reps ? item : best, null as (typeof historyItems[number] | null));
  const dailyRecords = new Map<string,number>();
  myEntries.forEach(item => dailyRecords.set(item.date,(dailyRecords.get(item.date)||0)+item.reps));
  const bestDay = [...dailyRecords.entries()].reduce((best,item) => !best || item[1] > best[1] ? item : best, null as [string,number] | null);
  const currentMonthTotal = myEntries.filter(item => item.date.startsWith(today().slice(0,7))).reduce((sum,item) => sum+item.reps,0);
  const selectedType = types.find(item => item.id === exerciseType) || types[0];
  const learnType = types.find(item => item.id === selectedLearn) || types[0];

  useEffect(() => {
    if (restRemaining <= 0) return;
    const timeoutId = window.setTimeout(() => setRestRemaining(value => Math.max(0,value-1)),1000);
    return () => window.clearTimeout(timeoutId);
  }, [restRemaining]);

  useEffect(() => {
    const handler = (event: Event) => { event.preventDefault(); setInstallPrompt(event); };
    const installed = () => { setIsInstalled(true); setInstallPrompt(null); };
    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', installed);
    const displayMode = window.matchMedia('(display-mode: standalone)');
    const displayModeChanged = (event: MediaQueryListEvent) => setIsInstalled(event.matches);
    displayMode.addEventListener('change', displayModeChanged);
    return () => { window.removeEventListener('beforeinstallprompt', handler); window.removeEventListener('appinstalled', installed); displayMode.removeEventListener('change', displayModeChanged); };
  }, []);

  useEffect(() => {
    if (!supabase) { setReady(true); return; }
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session?.user) {
        if (data.session.user.email_confirmed_at && emailVerificationStatus === 'processing') setEmailVerificationStatus('success');
        await loadCurrentUser(data.session.user.id);
      }
      if (alive) setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.user?.email_confirmed_at && emailVerificationStatus === 'processing') {
        setEmailVerificationStatus('success');
      }
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryMode(true);
        setAuthMode('recovery');
        setCurrent(null);
      } else if (session?.user) void loadCurrentUser(session.user.id);
      else { setCurrent(null); setMembers([]); setEntries([]); }
      setReady(true);
    });
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, []);

  async function loadCurrentUser(userId: string) {
    if (!supabase) return;
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).eq('is_active', true).maybeSingle();
    if (error || !data) { setCurrent(null); setNotice('حساب شما در گروه فعال نیست. با مدیر گروه تماس بگیرید.'); return; }
    setCurrent({ id: data.id, name: data.display_name, phone: data.phone || '', role: data.role });
  }

  useEffect(() => {
    if (!supabase || !current) return;
    let active = true;
    const channel = supabase.channel('pushup-bros-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, payload => {
        if (payload.eventType === 'DELETE') setMembers(old => old.filter(member => member.id !== (payload.old as any).id));
        else {
          const row = payload.new as any;
          if (!row.is_active) setMembers(old => old.filter(member => member.id !== row.id));
          else setMembers(old => [...old.filter(member => member.id !== row.id), { id: row.id, name: row.display_name, phone: row.phone || '', role: row.role }]);
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pushup_entries' }, payload => {
        if (payload.eventType === 'DELETE') setEntries(old => old.filter(item => item.id !== (payload.old as any).id));
        else {
          const row = payload.new as any;
          const item: Entry = { id: row.id, user_id: row.user_id, date: row.entry_date, reps: row.reps, sets: row.sets || 1, note: row.note || '', exercise_type: row.exercise_type || 'standard', session_id: row.session_id || null, created_at: row.created_at };
          setEntries(old => [...old.filter(entry => entry.id !== item.id), item]);
        }
      })
      .subscribe(status => {
        if (status !== 'SUBSCRIBED') return;
        // Fetch only after Realtime confirms the channel is live. This closes the
        // first-login race where a write could land between the snapshot and subscribe.
        Promise.all([
          supabase.from('profiles').select('*').eq('is_active', true),
          supabase.from('pushup_entries').select('*').order('entry_date', { ascending: false })
        ]).then(([profileResult, entryResult]) => {
          if (!active) return;
          if (profileResult.data) setMembers(old => mergeMembers(old, profileResult.data!.map((row: any) => ({ id: row.id, name: row.display_name, phone: row.phone || '', role: row.role }))));
          if (entryResult.data) setEntries(old => mergeEntries(old, entryResult.data!.map((row: any) => ({ id: row.id, user_id: row.user_id, date: row.entry_date, reps: row.reps, sets: row.sets || 1, note: row.note || '', exercise_type: row.exercise_type || 'standard', session_id: row.session_id || null, created_at: row.created_at }))));
        });
      });
    return () => { active = false; void supabase.removeChannel(channel); };
  }, [current?.id]);

  useEffect(() => {
    if (!firebaseApp || !current) return;
    let unsubscribe: (() => void) | undefined;
    isSupported().then(supported => {
      if (supported) unsubscribe = onMessage(getMessaging(firebaseApp), payload => {
        setNotice(payload.notification?.body || 'اعلان جدید دریافت شد.');
      });
    }).catch(() => undefined);
    return () => unsubscribe?.();
  }, [current?.id]);

  async function authenticate() {
    if (!supabase) { setNotice('اتصال Supabase برای ورود و ثبت‌نام واقعی تنظیم نشده است.'); return; }
    if (!email.trim()) { setNotice('ایمیل خود را وارد کنید.'); return; }
    if (authMode === 'reset') {
      const redirectTo = new URL(import.meta.env.BASE_URL, window.location.origin).toString();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      setNotice(error?.message || 'اگر این ایمیل در سامانه ثبت شده باشد، لینک بازیابی رمز عبور برای آن ارسال می‌شود. ایمیل خود را بررسی کنید.');
      return;
    }
    if (password.length < 6) { setNotice('رمز عبور باید حداقل ۶ کاراکتر باشد.'); return; }
    if (authMode === 'recovery') {
      if (password !== confirmPassword) { setNotice('تکرار رمز عبور با رمز جدید مطابقت ندارد.'); return; }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) { setNotice('تغییر رمز عبور انجام نشد: ' + error.message); return; }
      setRecoveryMode(false); setConfirmPassword(''); setPassword('');
      setNotice('رمز عبور با موفقیت تغییر کرد.');
      return;
    }
    if (authMode === 'signup') {
      const phone = normalizePhone(authPhone);
      if (!authName.trim()) { setNotice('نام خود را وارد کنید.'); return; }
      if (!phone) { setNotice('شماره موبایل را به شکل ۰۹۱۲۳۴۵۶۷۸۹ یا ۹۱۲۳۴۵۶۷۸۹ وارد کنید.'); return; }
      const emailRedirectTo = new URL(import.meta.env.BASE_URL, window.location.origin).toString();
      const result = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo,
          data: { display_name: authName.trim(), phone }
        }
      });
      setNotice(result.error?.message || 'حساب ساخته شد. لینک تأیید به ایمیل شما ارسال شد؛ پس از کلیک روی لینک به Push-up Bros برمی‌گردید.');
    } else {
      const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      setNotice(result.error?.message || 'ورود انجام شد.');
    }
  }

  async function saveWorkout() {
    const count = Number.parseInt(latin(reps).replace(/[^0-9]/g, ''), 10);
    if (!Number.isInteger(count) || count < 1 || count > 5000) { setNotice('تعداد شنا باید عددی بین ۱ تا ۵۰۰۰ باشد.'); return; }
    if (!current) return;
    setSaving(true);
    const workout: Entry = { id: crypto.randomUUID(), user_id: current.id, date: entryDate, reps: count, sets: 1, note: note.trim(), exercise_type: exerciseType };
    if (supabase) {
      const { data, error } = await supabase.from('pushup_entries').insert({
        user_id: current.id, entry_date: entryDate, reps: count, sets: 1, note: note.trim(), exercise_type: exerciseType
      }).select().single();
      if (error) { setNotice('ثبت تمرین انجام نشد: ' + error.message); setSaving(false); return; }
      workout.id = data.id;
      setEntries(old => [...old.filter(item => item.id !== workout.id), workout]);
      // Ask the server to notify the rest of the crew. Notification delivery is best-effort.
      void supabase.functions.invoke('send-push', { body: { entry_id: data.id } }).catch(error => console.warn('Push notification failed:', error));
    } else setEntries(old => [workout, ...old]);
    setReps('۳۰'); setNote(''); setSaving(false); setTab('log');
    setNotice('تمرین با موفقیت ثبت شد؛ خسته نباشی! 💪');
  }


  function startInteractiveWorkout() {
    const targetReps = Number.parseInt(latin(workoutReps),10);
    if (!Number.isInteger(workoutSets) || workoutSets < 1 || workoutSets > 20) { setNotice('تعداد ست باید بین ۱ تا ۲۰ باشد.'); return; }
    if (!Number.isInteger(targetReps) || targetReps < 1 || targetReps > 500) { setNotice('تعداد تکرار هر ست باید بین ۱ تا ۵۰۰ باشد.'); return; }
    setCompletedSets(0); setRestRemaining(0); setWorkoutStartedAt(Date.now()); setTab('workout');
  }

  function completeWorkoutSet() {
    if (!workoutStartedAt || restRemaining > 0 || completedSets >= workoutSets) return;
    const nextCompleted = completedSets + 1;
    setCompletedSets(nextCompleted);
    setRestRemaining(nextCompleted < workoutSets ? restDuration : 0);
    if (nextCompleted === workoutSets) setNotice('همه ست‌ها تکمیل شد؛ تمرینت را ذخیره کن. 💪');
  }

  async function finishInteractiveWorkout() {
    if (!current || !workoutStartedAt || completedSets < 1 || workoutSaving) return;
    const targetReps = Number.parseInt(latin(workoutReps),10);
    const sessionId = crypto.randomUUID();
    const entryDate = today();
    const completedAt = new Date().toISOString();
    const rows = Array.from({length:completedSets},() => ({
      user_id:current.id, entry_date:entryDate, reps:targetReps, sets:1,
      note:workoutNote.trim(), exercise_type:workoutExercise, session_id:sessionId
    }));
    setWorkoutSaving(true);
    if (supabase) {
      const {error:sessionError} = await supabase.from('workout_sessions').insert({
        id:sessionId,user_id:current.id,entry_date:entryDate,exercise_type:workoutExercise,
        started_at:new Date(workoutStartedAt).toISOString(),completed_at:completedAt,
        status:'completed',note:workoutNote.trim()
      });
      if(sessionError){setWorkoutSaving(false);setNotice('ذخیره جلسه تمرین ناموفق بود: '+sessionError.message);return;}
      const {data,error} = await supabase.from('pushup_entries').insert(rows).select();
      if(error || !data){
        await supabase.from('workout_sessions').delete().eq('id',sessionId);
        setWorkoutSaving(false);setNotice('ذخیره ست‌های تمرین ناموفق بود: '+(error?.message||'خطای نامشخص'));return;
      }
      const saved:Entry[] = data.map((row:any)=>({
        id:row.id,user_id:row.user_id,date:row.entry_date,reps:row.reps,sets:row.sets||1,
        note:row.note||'',exercise_type:row.exercise_type||workoutExercise,
        session_id:row.session_id||sessionId,created_at:row.created_at
      }));
      setEntries(old=>mergeEntries(old,saved));
      void supabase.functions.invoke('send-push',{body:{entry_id:data[0].id}})
        .catch(error=>console.warn('Push notification failed:',error));
    } else {
      const saved:Entry[]=rows.map(row=>({
        id:crypto.randomUUID(),user_id:row.user_id,date:row.entry_date,reps:row.reps,
        sets:1,note:row.note,exercise_type:row.exercise_type,session_id:sessionId,created_at:completedAt
      }));
      setEntries(old=>mergeEntries(old,saved));
    }
    setWorkoutStartedAt(null);setCompletedSets(0);setRestRemaining(0);setWorkoutNote('');
    setWorkoutSaving(false);setTab('history');setNotice('تمرین با موفقیت ذخیره شد؛ خسته نباشی! 💪');
  }

  function resetInteractiveWorkout() {
    if(completedSets>0 && !window.confirm('تمرین نیمه‌کاره حذف شود؟ ست‌های تکمیل‌شده ذخیره نخواهند شد.')) return;
    setWorkoutStartedAt(null);setCompletedSets(0);setRestRemaining(0);setTab('workout');
  }

  async function saveMember(memberId: string) {
    const name = memberEditingName.trim();
    const phone = normalizePhone(memberEditingPhone);
    if (!name || !phone) { setNotice('نام و شماره موبایل معتبر وارد کنید.'); return; }
    if (members.some(member => member.id !== memberId && member.phone === phone)) { setNotice('این شماره موبایل قبلاً برای عضو دیگری ثبت شده است.'); return; }
    if (!supabase) return;
    const { error } = await supabase.from('profiles').update({ display_name: name, phone }).eq('id', memberId);
    if (error) { setNotice('به‌روزرسانی عضو ناموفق بود: ' + error.message); return; }
    setMembers(old => old.map(member => member.id === memberId ? { ...member, name, phone } : member));
    if (current?.id === memberId) setCurrent({ ...current, name, phone });
    setMemberEditingId(null);
    setNotice('اطلاعات عضو به‌روزرسانی شد.');
  }

  async function deactivateMember(memberId: string) {
    if (!supabase || !isAdmin || memberId === current?.id) return;
    if (!window.confirm('این عضو از فهرست فعال گروه حذف شود؟ سابقه تمرین او حفظ می‌شود.')) return;
    const { error } = await supabase.from('profiles').update({ is_active: false }).eq('id', memberId);
    if (error) { setNotice('حذف عضو ناموفق بود: ' + error.message); return; }
    setMembers(old => old.filter(member => member.id !== memberId));
    setNotice('عضو از گروه فعال حذف شد.');
  }

  async function enableNotifications() {
    if (!firebaseApp || !supabase || !current || !vapidKey) {
      setNotice('برای فعال‌سازی اعلان، تنظیمات Firebase و کلید VAPID را در تنظیمات مخزن وارد کنید.');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') { setNotice('اجازه ارسال اعلان داده نشد.'); return; }
      const swUrl = new URL(import.meta.env.BASE_URL + 'fcm/firebase-messaging-sw.js', window.location.origin);
      Object.entries(firebaseConfig).forEach(([key, value]) => swUrl.searchParams.set(key, value || ''));
      const registration = await navigator.serviceWorker.register(swUrl.toString(), { scope: import.meta.env.BASE_URL + 'fcm/', updateViaCache: 'none' });
      await waitForServiceWorkerActivation(registration);
      const token = await getToken(getMessaging(firebaseApp), { vapidKey, serviceWorkerRegistration: registration });
      if (!token) throw new Error('توکن اعلان دریافت نشد.');
      const { error } = await supabase.from('push_subscriptions').upsert({ user_id: current.id, token, updated_at: new Date().toISOString() }, { onConflict: 'token' });
      if (error) throw error;
      setPushEnabled(true); setNotice('اعلان‌های Push-up Bros فعال شد.');
    } catch (error: unknown) {
      console.error('Push notification activation failed:', error);
      let detail = '';
      if (error && typeof error === 'object') {
        const value = error as { message?: unknown; code?: unknown; details?: unknown; hint?: unknown };
        detail = [value.message, value.code, value.details, value.hint]
          .filter(item => item !== undefined && item !== null && String(item).trim() !== '')
          .map(String)
          .join(' — ');
      } else if (error !== undefined && error !== null) {
        detail = String(error);
      }
      if (!detail) {
        try { detail = JSON.stringify(error); } catch { detail = ''; }
      }
      setNotice('فعال‌سازی اعلان ناموفق بود: ' + (detail || 'جزئیات خطا در Console مرورگر ثبت شد.'));
    }
  }

  async function installApp() {
    if (isInstalled) { setNotice('برنامه هم‌اکنون به‌صورت اپلیکیشن نصب شده است. آن را از آیکون صفحه اصلی باز کنید.'); return; }
    if (!installPrompt) { const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent); setNotice(isIos ? 'در Safari روی دکمه Share بزنید و Add to Home Screen را انتخاب کنید؛ سپس برنامه را از آیکون جدید باز کنید.' : 'در Chrome منوی سه‌نقطه را باز کنید و Install app یا Add to Home screen را بزنید. اگر گزینه نصب نیست، صفحه را تازه‌سازی کنید و دوباره امتحان کنید.'); return; }
    await installPrompt.prompt(); const choice = await installPrompt.userChoice; if (choice?.outcome === 'accepted') setNotice('در حال نصب Push-up Bros…'); setInstallPrompt(null);
  }

  async function signOut() { if (supabase) await supabase.auth.signOut(); setCurrent(null); setTab('log'); }

  if (!ready) return <div className="loading-screen">در حال آماده‌سازی گروه…</div>;
  if (emailVerificationStatus) {
    const query = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const verificationError = query.get('error_description') || query.get('error') || hash.get('error_description') || hash.get('error');
    return <div className="auth-screen"><section className="glass auth-card verification-card">
      <div className={`verification-icon ${emailVerificationStatus}`}>
        {emailVerificationStatus === 'success' ? <Check size={30}/> : emailVerificationStatus === 'error' ? <X size={30}/> : <Activity size={30}/>}
      </div>
      <div className="eyebrow">Push-up Bros · تأیید ایمیل</div>
      <h1>{emailVerificationStatus === 'success' ? 'ایمیل شما تأیید شد!' : emailVerificationStatus === 'error' ? 'تأیید ایمیل انجام نشد' : 'در حال تأیید ایمیل…'}</h1>
      <p>{emailVerificationStatus === 'success'
        ? 'حساب شما با موفقیت فعال شد. خوش آمدی! حالا می‌توانی وارد گروه شوی و تمرین‌هایت را ثبت کنی.'
        : emailVerificationStatus === 'error'
          ? (verificationError ? 'لینک تأیید معتبر نیست یا منقضی شده است. دوباره ثبت‌نام کنید یا از مدیر گروه لینک تازه بخواهید.' : 'لینک تأیید معتبر نیست یا منقضی شده است. دوباره تلاش کنید.')
          : 'لطفاً چند لحظه صبر کن؛ در حال بررسی لینک امن تأیید حساب هستیم.'}</p>
      {emailVerificationStatus === 'success' && <button className="neon-button full" onClick={() => {
        void supabase?.auth.signOut();
        setCurrent(null);
        setAuthMode('signin');
        setEmailVerificationStatus(null);
        window.history.replaceState({}, document.title, new URL(import.meta.env.BASE_URL, window.location.origin).toString());
      }}>رفتن به صفحه ورود</button>}
      {emailVerificationStatus === 'error' && <button className="neon-button full" onClick={() => {
        setEmailVerificationStatus(null);
        setAuthMode('signup');
        window.history.replaceState({}, document.title, new URL(import.meta.env.BASE_URL, window.location.origin).toString());
      }}>بازگشت به ثبت‌نام</button>}
      {emailVerificationStatus === 'processing' && <span className="verification-loader" aria-label="در حال بارگذاری"/>}
      <div className="hint">قوی‌تر در کنار هم 💪</div>
    </section></div>;
  }
  if (supabase && (!current || recoveryMode)) return <div className="auth-screen"><section className="glass auth-card">
    <div className="brand-mark"><Dumbbell size={23}/></div>
    <div className="eyebrow">به جمع دوستانت بپیوند</div><h1>Push-up Bros</h1>
    <p>{authMode === 'signup' ? 'حساب بساز و به چالش گروهی ملحق شو.' : authMode === 'reset' ? 'ایمیل حساب خود را وارد کن تا لینک بازیابی رمز برایت ارسال شود.' : authMode === 'recovery' ? 'یک رمز عبور جدید و امن برای حسابت انتخاب کن.' : 'برای ثبت تمرین و دیدن رقابت گروه وارد شو.'}</p>
    {authMode === 'signup' && <><label>نام نمایشی<input value={authName} onChange={event => setAuthName(event.target.value)} placeholder="نام شما"/></label><label>شماره موبایل<div className="phone-input"><span>+98</span><input value={authPhone} onChange={event => setAuthPhone(event.target.value.replace(/[^0-9۰-۹٠-٩+]/g, ''))} placeholder="۰۹۱۲۳۴۵۶۷۸۹"/></div></label></>}
    <label>ایمیل<input type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com" autoComplete="email"/></label>
    {(authMode === 'signin' || authMode === 'signup' || authMode === 'recovery') && <label>{authMode === 'recovery' ? 'رمز عبور جدید' : 'رمز عبور'}<input type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="حداقل ۶ کاراکتر" autoComplete={authMode === 'recovery' ? 'new-password' : 'current-password'}/></label>}
    {authMode === 'recovery' && <label>تکرار رمز عبور جدید<input type="password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} placeholder="رمز عبور جدید را تکرار کن" autoComplete="new-password"/></label>}
    <button className="neon-button full" onClick={authenticate}>{authMode === 'signup' ? 'ایجاد حساب' : authMode === 'reset' ? 'ارسال لینک بازیابی' : authMode === 'recovery' ? 'ذخیره رمز عبور جدید' : 'ورود به حساب'}</button>
    {authMode === 'signin' && <button className="link-button" onClick={() => { setNotice(''); setAuthMode('reset'); }}>رمز عبور را فراموش کرده‌اید؟</button>}
    {(authMode === 'signup' || authMode === 'signin') && <button className="link-button" onClick={() => { setNotice(''); setAuthMode(authMode === 'signup' ? 'signin' : 'signup'); }}>{authMode === 'signup' ? 'حساب دارید؟ وارد شوید' : 'حساب ندارید؟ ثبت‌نام کنید'}</button>}
    {(authMode === 'reset' || authMode === 'recovery') && <button className="link-button" onClick={() => { setNotice(''); setPassword(''); setConfirmPassword(''); setRecoveryMode(false); setAuthMode('signin'); }}>بازگشت به ورود</button>}
    {notice && <p className="notice error">{notice}</p>}
  </section></div>;


  return <div className="app-shell" dir="rtl">
    <header className="app-header glass">
      <div className="brand-lockup"><div className="brand-mark"><Dumbbell size={21}/></div><div><b>Push-up Bros</b><small>قوی‌تر در کنار هم</small></div></div>
      <div className="header-actions"><span className="live-status"><i/> گروه فعال</span>{!isInstalled && <button className="icon-action" onClick={installApp} title="نصب برنامه"><Download size={18}/></button>}<button className="icon-action" onClick={enableNotifications} title="فعال‌سازی اعلان"><Bell size={18}/></button></div>
    </header>
    <main key={tab} className="main-content page-transition" onTouchStart={handleSwipeStart} onTouchEnd={handleSwipeEnd}>
      <section className="welcome-strip"><div><div className="eyebrow"><Zap size={13}/> چالش امروز</div><h1>سلام {current?.name || 'دوست'}! <span>آماده‌ای؟</span></h1><p>هر تکرار، یک قدم به هدف نزدیک‌ترت می‌کند.</p></div><div className="today-counter"><Flame size={18}/><b>{fa(myToday)}</b><small>شنا امروز</small></div></section>
      <div className="swipe-guide" aria-label="برای جابه‌جایی بین بخش‌ها به راست یا چپ بکشید">
        <span className="swipe-guide-motion" aria-hidden="true">↔</span>
        <div><b>بین بخش‌ها راحت جابه‌جا شو</b><small>به راست بکش: {nextSwipeLabel}{visibleSwipeIndex > 0 ? ' · به چپ بکش: ' + previousSwipeLabel : ' · برای برگشت از بخش بعدی به چپ بکش'}</small></div>
        <span className="swipe-guide-tag">ویژه موبایل</span>
      </div>

      {tab === 'log' && <section className="workout-layout">
        <div className="glass workout-card">
          <div className="section-heading"><div><span className="eyebrow">ثبت سریع تمرین</span><h2><Dumbbell size={19}/> امروز چندتا شنا زدی؟</h2></div><span className="pulse-dot"/></div>
          <label className="big-count-label">تعداد کل شنا</label>
          <div className="count-control"><button aria-label="کاهش تعداد" onClick={() => setReps(String(Math.max(1, (Number(latin(reps)) || 1) - 1)))}>−</button><input aria-label="تعداد شنا" type="text" inputMode="numeric" pattern="[0-9۰-۹٠-٩]*" autoComplete="off" value={fa(reps)} onChange={event => setReps(latin(event.target.value).replace(/[^0-9]/g, '').slice(0, 4))}/><button aria-label="افزایش تعداد" onClick={() => setReps(String(Math.min(5000, (Number(latin(reps)) || 0) + 1)))}>+</button></div>
          <div className="quick-reps" aria-label="انتخاب سریع تعداد شنا">
            {[20, 25, 30, 35, 45, 50, 60].map(value => (
              <button key={value} type="button" className={Number(latin(reps)) === value ? 'quick-rep active' : 'quick-rep'} onClick={() => setReps(String(value))}>{fa(value)}</button>
            ))}
          </div>
          <label className="form-label">نوع شنا</label><select className="neon-select" value={exerciseType} onChange={event => setExerciseType(event.target.value)}>{types.map(type => <option key={type.id} value={type.id}>{type.name} · {type.level}</option>)}</select>
          <div className="selected-tip"><b>{selectedType.name}</b><p>{selectedType.cue}</p></div>
          <label className="form-label">تاریخ تمرین</label><DatePicker calendar={persian} locale={persian_fa} calendarPosition="bottom-right" format="YYYY/MM/DD" value={new Date(entryDate + 'T12:00:00')} inputClass="neon-input jalali-input" onChange={date => { if (date) { const selected = date.toDate(); setEntryDate(selected.getFullYear() + '-' + String(selected.getMonth() + 1).padStart(2, '0') + '-' + String(selected.getDate()).padStart(2, '0')); } }}/>
          <label className="form-label">یادداشت (اختیاری)</label><input className="neon-input" value={note} onChange={event => setNote(event.target.value)} placeholder="مثلاً بعد از تمرین باشگاه"/>
          <button className="neon-button full save-button" disabled={saving} onClick={saveWorkout}><Check size={18}/>{saving ? 'در حال ثبت…' : 'ثبت تمرین'}</button>
          <button className="neon-button secondary full" type="button" onClick={() => setTab('workout')}><Play size={17}/> شروع تمرین تعاملی</button>
        </div>
        <aside className="side-stats">
          <div className="glass mini-stat"><span className="stat-icon cyan"><Activity/></span><small>مجموع امسال</small><strong>{fa(myYear.toLocaleString())}</strong><span>تکرار ثبت‌شده</span></div>
          <div className="glass mini-stat"><span className="stat-icon pink"><Trophy/></span><small>جایگاه شما</small><strong>{fa((leaderboard.findIndex(member => member.id === current?.id) + 1) || '—')}</strong><span>در جدول ماهانه</span></div>
          <div className="glass mini-stat encouragement"><Flame/><b>پیوستگی مهم‌تر از رکورد است</b><p>با فرم درست و استراحت کافی پیشرفت کن.</p></div>
        </aside>
      </section>}


      {tab === 'log' && <section className="glass recent-panel"><div className="section-heading"><div><span className="eyebrow">فعالیت گروه</span><h2><Activity size={19}/> آخرین تمرین‌ها</h2><p className="recent-caption">۵۰ تمرین اخیر گروه</p></div><span className="status-tag">{fa(Math.min(entries.length, 50))} تمرین</span></div><div className="recent-workouts-list" role="region" aria-label="۵۰ تمرین اخیر گروه" tabIndex={0}>{entries.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 50).map(entry => <div className="leader-item activity-item" key={entry.id}><div className="member-avatar">{members.find(member => member.id === entry.user_id)?.name.slice(0, 1) || '؟'}</div><b>{members.find(member => member.id === entry.user_id)?.name || 'عضو گروه'}</b><small>{types.find(type => type.id === entry.exercise_type)?.name || 'شنا'}</small><span className="activity-date">{formatPersianDate(entry.date)}</span><strong>{fa(entry.reps)} <small>تکرار</small></strong></div>)}{entries.length === 0 && <p className="empty-state">هنوز تمرینی ثبت نشده است.</p>}</div></section>}

      {tab === 'workout' && <section className="glass content-panel workout-session-panel">
        <div className="section-heading"><div><span className="eyebrow">تمرین مرحله‌به‌مرحله</span><h2><Dumbbell size={19}/> تمرین تعاملی</h2></div><span className="status-tag">{workoutStartedAt ? 'در حال تمرین' : 'آماده شروع'}</span></div>
        {!workoutStartedAt ? <>
          <p className="session-intro">تمرینت را تنظیم کن؛ هر ست را پس از کامل کردن علامت بزن و بین ست‌ها استراحت کن.</p>
          <label className="form-label">نوع شنا</label>
          <select className="neon-select" value={workoutExercise} onChange={event=>setWorkoutExercise(event.target.value)}>{types.map(type=><option key={type.id} value={type.id}>{type.name} · {type.level}</option>)}</select>
          <div className="session-config-grid">
            <label className="form-label">تعداد ست<input className="neon-input" type="number" min="1" max="20" value={workoutSets} onChange={event=>setWorkoutSets(Number(event.target.value))}/></label>
            <label className="form-label">تکرار هر ست<input className="neon-input" type="text" inputMode="numeric" value={fa(workoutReps)} onChange={event=>setWorkoutReps(latin(event.target.value).replace(/[^0-9]/g,'').slice(0,3))}/></label>
          </div>
          <label className="form-label">استراحت بین ست‌ها</label>
          <select className="neon-select" value={restDuration} onChange={event=>setRestDuration(Number(event.target.value))}><option value={30}>۳۰ ثانیه</option><option value={60}>۱ دقیقه</option><option value={90}>۱ دقیقه و ۳۰ ثانیه</option><option value={120}>۲ دقیقه</option><option value={180}>۳ دقیقه</option></select>
          <label className="form-label">یادداشت (اختیاری)</label><input className="neon-input" value={workoutNote} onChange={event=>setWorkoutNote(event.target.value)} placeholder="مثلاً تمرین بعد از گرم‌کردن"/>
          <div className="selected-tip"><b>{types.find(type=>type.id===workoutExercise)?.name||'شنا معمولی'}</b><p>هدف این جلسه: {fa(workoutSets)} ست × {fa(workoutReps||'0')} تکرار</p></div>
          <button className="neon-button full" onClick={startInteractiveWorkout}><Play size={17}/> شروع تمرین</button>
        </> : <>
          <div className="session-progress-heading"><strong>{fa(completedSets)} از {fa(workoutSets)} ست تکمیل شده</strong><span>{fa(Math.round(completedSets/workoutSets*100))}٪</span></div>
          <div className="session-progress-track"><span style={{width:`${completedSets/workoutSets*100}%`}}/></div>
          <div className="session-set-grid">{Array.from({length:workoutSets},(_,index)=><div className={index<completedSets?'session-set done':index===completedSets?'session-set current':'session-set'} key={index}><span>{index<completedSets?<Check size={18}/>:fa(index+1)}</span><b>ست {fa(index+1)}</b><small>{fa(workoutReps)} تکرار</small></div>)}</div>
          {restRemaining>0 && <div className="rest-timer-card"><Timer size={22}/><small>زمان استراحت</small><strong>{fa(String(Math.floor(restRemaining/60)).padStart(2,'0'))}:{fa(String(restRemaining%60).padStart(2,'0'))}</strong><button className="link-button" onClick={()=>setRestRemaining(0)}>پایان استراحت</button></div>}
          {completedSets<workoutSets?<button className="neon-button full" disabled={restRemaining>0} onClick={completeWorkoutSet}><Check size={18}/>{restRemaining>0?'در حال استراحت…':`تکمیل ست ${fa(completedSets+1)}`}</button>:<div className="selected-tip"><b>آفرین! تمام ست‌ها تکمیل شدند.</b><p>حالا تمرین را ذخیره کن تا به سوابق و آمار شخصی اضافه شود.</p></div>}
          <button className="neon-button secondary full" disabled={completedSets<1||workoutSaving} onClick={finishInteractiveWorkout}><Check size={17}/>{workoutSaving?'در حال ذخیره…':'پایان و ذخیره تمرین'}</button>
          <button className="link-button" onClick={resetInteractiveWorkout}><RotateCcw size={14}/> لغو تمرین</button>
        </>}
      </section>}

      {tab === 'history' && <section className="glass content-panel">
        <div className="section-heading"><div><span className="eyebrow">عملکرد شخصی</span><h2><History size={19}/> سوابق و رکوردهای من</h2></div><span className="status-tag">{fa(historyItems.length)} جلسه</span></div>
        <div className="personal-record-grid">
          <div className="glass mini-stat"><span className="stat-icon cyan"><Trophy/></span><small>بیشترین تکرار در یک جلسه</small><strong>{fa(bestSession?.reps||0)}</strong><span>{bestSession?formatPersianDate(bestSession.date):'هنوز رکوردی ثبت نشده'}</span></div>
          <div className="glass mini-stat"><span className="stat-icon pink"><Flame/></span><small>بیشترین تکرار در یک روز</small><strong>{fa(bestDay?.[1]||0)}</strong><span>{bestDay?formatPersianDate(bestDay[0]):'هنوز رکوردی ثبت نشده'}</span></div>
          <div className="glass mini-stat"><span className="stat-icon cyan"><Activity/></span><small>مجموع تمرین‌های من</small><strong>{fa(myEntries.reduce((sum,item)=>sum+item.reps,0).toLocaleString())}</strong><span>{fa(historyItems.length)} جلسه ثبت‌شده</span></div>
          <div className="glass mini-stat"><span className="stat-icon pink"><History/></span><small>مجموع تکرار این ماه</small><strong>{fa(currentMonthTotal.toLocaleString())}</strong><span>از ابتدای ماه جاری</span></div>
        </div>
        <div className="section-heading history-heading"><div><span className="eyebrow">تاریخچه فعالیت</span><h2>تمرین‌های تکمیل‌شده</h2></div></div>
        <div className="history-list">{historyItems.slice(0,100).map(item=><article className="history-item" key={item.id}>
          <div className="history-item-icon"><Dumbbell size={18}/></div>
          <div className="history-item-main"><b>{types.find(type=>type.id===item.exercise_type)?.name||'شنا'}</b><small>{formatPersianDate(item.date)} · {item.session_id?`${fa(item.sets)} ست`:'ثبت سریع'}</small>{item.note&&<small>{item.note}</small>}</div>
          <strong>{fa(item.reps.toLocaleString())}<small> تکرار</small></strong>
        </article>)}{historyItems.length===0&&<p className="empty-state">هنوز تمرینی ثبت نکرده‌ای. اولین تمرینت را شروع کن!</p>}</div>
      </section>}

      {tab === 'learn' && <section className="glass content-panel"><div className="section-heading"><div><span className="eyebrow">آموزش حرکت‌ها</span><h2><BookOpen size={19}/> کتابخانه شنا</h2></div></div>
        <div className="learning-layout"><div className="type-list">{types.map(type => <button key={type.id} className={selectedLearn === type.id ? 'type-option active' : 'type-option'} onClick={() => setSelectedLearn(type.id)}><span>{type.name}</span><small>{type.level}</small></button>)}</div>
          <article className="type-detail"><div className="demo-stage">
              {learnType.videoId ? <iframe className="exercise-video" src={`https://www.youtube-nocookie.com/embed/${learnType.videoId}`} title={`آموزش ${learnType.name}`} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /> : null}
              {!learnType.videoId && learnType.gif && learnType.id !== 'archer' ? <img className="exercise-gif" src={learnType.gif} alt={`نمایش متحرک ${learnType.name}`} loading="lazy" onError={event => { event.currentTarget.style.display = 'none'; event.currentTarget.nextElementSibling?.classList.add('visible'); }} /> : null}
              <div className={learnType.videoId || (learnType.gif && learnType.id !== 'archer') ? 'demo-fallback' : 'demo-fallback visible'}>
                <b>دموی آموزشی این حرکت</b>
                <span>اگر ویدئو در این صفحه پخش نشد، آموزش را در سایت اصلی باز کن</span>
                <a href={learnType.demo} target="_blank" rel="noreferrer">باز کردن ویدئوی آموزشی ↗</a>
              </div>
              <span className="demo-caption">{learnType.videoId ? 'ویدئوی آموزشی' : learnType.gif && learnType.id !== 'archer' ? 'نمایش متحرک حرکت' : 'راهنمای تصویری حرکت'}</span>
            </div>
            <div className="type-meta"><span>{learnType.level}</span><span>{learnType.muscles}</span></div><h3>{learnType.name}</h3><p>{learnType.description}</p><div className="instruction"><b>نکته اجرای صحیح</b><p>{learnType.cue}</p></div><div className="warning"><b>مراقب باش</b><p>{learnType.warning}</p></div><a className="demo-link" href={learnType.demo} target="_blank" rel="noreferrer">تماشای ویدئوی آموزشی حرکت ↗</a>
          </article></div>
        <p className="safety-footnote">اگر هنگام حرکت درد تیز یا غیرعادی احساس کردی، تمرین را متوقف کن. ابتدا حرکت‌های ساده‌تر را با فرم صحیح یاد بگیر و به‌تدریج سختی را افزایش بده.</p>
      </section>}

      {tab === 'leaderboard' && <>
        <section className="glass content-panel">
          <div className="section-heading"><div><span className="eyebrow">رقابت دوستانه · رتبه‌بندی سالانه</span><h2><Trophy size={19}/> جدول رتبه‌بندی سالانه</h2></div><label className="year-picker-label">سال <select className="year-picker" value={year} onChange={event => setYear(event.target.value)}>{[2026, 2027, 2028, 2029, 2030].map(value => <option key={value} value={String(value)}>{fa(value)}</option>)}</select></label></div>
          <div className="leaderboard-list">{leaderboard.map((member, index) => <div className={member.id === current?.id ? 'leader-item you' : 'leader-item'} key={member.id}><span className="leader-rank">{fa(index + 1)}</span><div className="member-avatar">{member.name.slice(0, 1)}</div><b>{member.name}{member.id === current?.id ? ' (شما)' : ''}</b><strong>{fa(member.total.toLocaleString())} <small>شنا در سال</small></strong></div>)}{leaderboard.length === 0 && <p className="empty-state">هنوز عضوی در جدول نیست.</p>}</div>
        </section>
        <section className="glass content-panel" style={{ marginTop: '24px' }}>
          <div className="section-heading"><div><span className="eyebrow">رقابت دوستانه · رتبه‌بندی ماهانه</span><h2><Trophy size={19}/> برترین‌های این ماه</h2></div><span className="status-tag">{fa(new Intl.DateTimeFormat('fa-IR-u-ca-persian', { month: 'long', timeZone: 'Asia/Tehran' }).format(new Date()))}</span></div>
          <div className="leaderboard-list">{monthlyLeaderboard.map((member, index) => <div className={member.id === current?.id ? 'leader-item you' : 'leader-item'} key={member.id}><span className="leader-rank">{fa(index + 1)}</span><div className="member-avatar">{member.name.slice(0, 1)}</div><b>{member.name}{member.id === current?.id ? ' (شما)' : ''}</b><strong>{fa(member.total.toLocaleString())} <small>شنا در این ماه</small></strong></div>)}{monthlyLeaderboard.length === 0 && <p className="empty-state">هنوز تمرینی در این ماه ثبت نشده است.</p>}</div>
        </section>
      </>}

      {tab === 'profile' && <section className="glass content-panel"><div className="section-heading"><div><span className="eyebrow">حساب کاربری</span><h2><ShieldCheck size={19}/> تنظیمات و اعلان‌ها</h2></div></div><div className="profile-summary"><div className="member-avatar large">{current?.name.slice(0, 1)}</div><div><b>{current?.name}</b><small>{current?.phone || current?.id}</small></div></div><div className="setting-row"><div><b>اعلان‌های گروه</b><small>وقتی دوستانت تمرین ثبت می‌کنند اعلان بگیر</small></div><button className="neon-button" onClick={enableNotifications}><Bell size={16}/> فعال‌سازی</button></div><div className="setting-row"><div><b>نصب روی گوشی</b><small>{isInstalled ? "برنامه در حالت اپلیکیشن نصب شده است؛ از آیکون صفحه اصلی بازش کن" : "برای باز شدن بدون نوار مرورگر، برنامه را نصب کن"}</small></div><button className="neon-button secondary" onClick={installApp}><Smartphone size={16}/> {isInstalled ? "وضعیت نصب" : "نصب برنامه"}</button></div><div className="setting-row"><div><b>وضعیت سرویس اعلان</b><small>{firebaseReady ? 'Firebase آماده پیکربندی است' : 'نیازمند تنظیم کلیدهای Firebase در مخزن'}</small></div><span className="status-tag">{pushEnabled ? 'فعال' : 'تنظیم نشده'}</span></div>{isAdmin && <button className="neon-button secondary" onClick={() => setTab('members')}><Users size={16}/> مدیریت اعضا</button>}<button className="logout-button" onClick={signOut}><LogOut size={16}/> خروج از حساب</button></section>}

      {tab === 'members' && isAdmin && <section className="glass content-panel"><div className="section-heading"><div><span className="eyebrow">اعضای گروه</span><h2><Users size={19}/> مدیریت اعضا</h2></div></div>{members.map(member => <div className="member-admin-row" key={member.id}><div className="member-avatar">{member.name.slice(0, 1)}</div>{memberEditingId === member.id ? <div className="member-edit"><input value={memberEditingName} onChange={event => setMemberEditingName(event.target.value)} placeholder="نام عضو"/><input value={memberEditingPhone} onChange={event => setMemberEditingPhone(event.target.value)} placeholder="شماره موبایل"/><button className="neon-button" onClick={() => saveMember(member.id)}>ذخیره</button><button className="logout-button" onClick={() => setMemberEditingId(null)}>لغو</button></div> : <><b>{member.name}</b><small>{member.role === 'admin' ? 'مدیر' : 'عضو'}</small><button className="neon-button secondary" onClick={() => { setMemberEditingId(member.id); setMemberEditingName(member.name); setMemberEditingPhone(member.phone); }}>ویرایش</button>{member.id !== current?.id && <button className="logout-button" onClick={() => deactivateMember(member.id)}>حذف از گروه</button>}</>}</div>)}</section>}
    </main>
    <nav className="bottom-nav"><button className={tab === 'log' ? 'active' : ''} onClick={() => setTab('log')}><Plus/><span>ثبت سریع</span></button><button className={tab === 'workout' ? 'active' : ''} onClick={() => setTab('workout')}><Play/><span>تمرین</span></button><button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}><History/><span>سوابق</span></button><button className={tab === 'leaderboard' ? 'active' : ''} onClick={() => setTab('leaderboard')}><Trophy/><span>رتبه‌بندی</span></button><button className={tab === 'learn' ? 'active' : ''} onClick={() => setTab('learn')}><BookOpen/><span>آموزش</span></button><button className={tab === 'profile' || tab === 'members' ? 'active' : ''} onClick={() => setTab('profile')}><Users/><span>حساب من</span></button></nav>
    {notice && <div className="toast" role="status">{notice}<button onClick={() => setNotice('')}><X size={16}/></button></div>}
  </div>;
}

function mergeMembers(oldItems: Member[], incoming: Member[]) {
  const map = new Map(oldItems.map(item => [item.id, item]));
  incoming.forEach(item => map.set(item.id, item));
  return [...map.values()];
}
function mergeEntries(oldItems: Entry[], incoming: Entry[]) {
  const map = new Map(oldItems.map(item => [item.id, item]));
  incoming.forEach(item => map.set(item.id, item));
  return [...map.values()];
}

export default App;