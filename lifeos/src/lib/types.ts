/** Tipos das tabelas do banco (ver supabase/migrations). */

export interface Base {
  id: string;
  user_id: string;
  created_at: string;
  updated_at?: string;
}

export type ThemePref = "light" | "dark" | "system";
export type Accent = "emerald" | "blue" | "violet" | "amber" | "rose" | "cyan" | "slate";

export interface NotificationPrefs {
  all_enabled?: boolean;
  push?: boolean;
  bills?: { enabled?: boolean; days_before?: number };
  tasks?: { enabled?: boolean };
  events?: { enabled?: boolean; minutes_before?: number };
  habits?: { enabled?: boolean; time?: string };
  workouts?: { enabled?: boolean };
  work?: { enabled?: boolean };
  goals?: { enabled?: boolean; days_before?: number };
  projects?: { enabled?: boolean; days_before?: number };
  study?: { enabled?: boolean };
}

export interface ProfileSettings {
  modules?: Partial<Record<ModuleKey, boolean>>;
  dashboard?: { id: string; hidden?: boolean }[];
  notifications?: NotificationPrefs;
  assistant?: { consent?: Partial<Record<ModuleKey, boolean>>; ai_enabled?: boolean };
  finance?: {
    essentials_pct?: number;
    wants_pct?: number;
    savings_pct?: number;
    emergency_months?: number;
    expected_return_yearly?: number;
    inflation_yearly?: number;
  };
  gamification?: boolean;
  offline_cache?: boolean;
  onboarding?: {
    personal_goals?: string;
    financial_goals?: string;
    professional_goals?: string;
    physical_goals?: string;
    languages?: string[];
    work_routine?: string;
  };
  week_starts_on?: 0 | 1;
}

export type ModuleKey =
  | "finance"
  | "productivity"
  | "habits"
  | "goals"
  | "career"
  | "health"
  | "learning"
  | "opportunities"
  | "shopping"
  | "projects"
  | "brain"
  | "assistant"
  | "reports";

export interface Profile {
  id: string;
  display_name: string | null;
  avatar_path: string | null;
  currency: string;
  timezone: string;
  theme: ThemePref;
  accent: Accent;
  settings: ProfileSettings;
  onboarded_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Category extends Base {
  kind: "expense" | "income";
  name: string;
  color: string;
  icon: string;
  essential: boolean;
  monthly_budget: number | null;
  archived: boolean;
}

export interface Account extends Base {
  name: string;
  type: "checking" | "savings" | "cash" | "credit_card" | "investment" | "other";
  initial_balance: number;
  include_in_balance: boolean;
  color: string;
  archived: boolean;
}

export interface Transaction extends Base {
  kind: "income" | "expense" | "transfer";
  amount: number;
  description: string;
  date: string;
  status: "paid" | "pending";
  paid_at: string | null;
  is_fixed: boolean;
  category_id: string | null;
  account_id: string | null;
  to_account_id: string | null;
  recurrence_id: string | null;
  installment_group: string | null;
  installment_number: number | null;
  installment_total: number | null;
  project_id: string | null;
  goal_id: string | null;
  wishlist_id: string | null;
  notes: string | null;
}

export interface Recurrence extends Base {
  kind: "income" | "expense";
  description: string;
  amount: number;
  category_id: string | null;
  account_id: string | null;
  frequency: "weekly" | "monthly" | "yearly";
  interval_count: number;
  start_date: string;
  end_date: string | null;
  is_fixed: boolean;
  active: boolean;
  generated_until: string | null;
}

export interface Debt extends Base {
  name: string;
  creditor: string | null;
  original_amount: number | null;
  balance: number;
  monthly_rate: number;
  min_payment: number | null;
  due_day: number | null;
  status: "active" | "paid" | "negotiating";
  notes: string | null;
}

export interface Asset extends Base {
  name: string;
  type: string;
  institution: string | null;
  invested: number;
  current_value: number;
  liquidity: string | null;
  maturity_date: string | null;
  value_date: string;
  notes: string | null;
}

export interface NetWorthSnapshot extends Base {
  month: string;
  cash: number;
  investments: number;
  debts: number;
  net_worth: number;
}

export type GoalArea = "financial" | "professional" | "academic" | "physical" | "personal" | "entrepreneurial" | "patrimonial";
export type Horizon = "30d" | "90d" | "1y" | "3y" | "5y" | "10y";

export interface Goal extends Base {
  title: string;
  area: GoalArea;
  horizon: Horizon;
  objective: string | null;
  actions: string | null;
  unit: string;
  start_value: number;
  target_value: number | null;
  current_value: number;
  start_date: string;
  deadline: string | null;
  status: "active" | "paused" | "done" | "dropped";
  completed_at: string | null;
  color: string;
}
export interface GoalStep extends Base {
  goal_id: string;
  title: string;
  done: boolean;
  due_date: string | null;
  position: number;
}
export interface GoalProgress extends Base {
  goal_id: string;
  date: string;
  value: number;
  note: string | null;
}

export interface Project extends Base {
  name: string;
  description: string | null;
  category: "game" | "app" | "site" | "content" | "digital_business" | "professional" | "personal" | "other";
  objective: string | null;
  start_date: string;
  deadline: string | null;
  budget: number | null;
  status: "planning" | "active" | "paused" | "done" | "cancelled";
  priority: number;
  color: string;
  links: { title: string; url: string }[];
  goal_id: string | null;
}
export interface ProjectStage extends Base {
  project_id: string;
  name: string;
  due_date: string | null;
  done: boolean;
  position: number;
}
export interface ActivityLog extends Base {
  entity: string;
  entity_id: string;
  project_id: string | null;
  action: "insert" | "update" | "delete";
  summary: string;
  changes: Record<string, { de: unknown; para: unknown }>;
}

export interface Opportunity extends Base {
  title: string;
  category: string;
  description: string | null;
  initial_investment: number;
  monthly_costs: number;
  expected_monthly_revenue: number | null;
  hours_per_week: number;
  difficulty: number;
  risk: number;
  growth: number;
  competition: number;
  knowledge_required: string | null;
  payback_months: number | null;
  status: "idea" | "researching" | "testing" | "active" | "discarded" | "converted";
  sources: string | null;
  links: { title: string; url: string }[];
  viability: Record<string, number> | null;
  project_id: string | null;
}

export interface WishlistItem extends Base {
  name: string;
  category: string | null;
  priority: number;
  target_price: number | null;
  status: "wanted" | "planned" | "bought" | "dropped";
  url: string | null;
  notes: string | null;
  goal_id: string | null;
  bought_on: string | null;
  bought_price: number | null;
  store: string | null;
  warranty_until: string | null;
}
export interface PriceRecord extends Base {
  item_id: string;
  store: string;
  price: number;
  installments: number;
  installment_value: number | null;
  shipping: number;
  url: string | null;
  recorded_on: string;
  notes: string | null;
}

export type Area = "personal" | "professional" | "financial" | "educational" | "health" | "other";

export interface Task extends Base {
  title: string;
  notes: string | null;
  area: Area;
  priority: number;
  status: "todo" | "doing" | "done";
  due_date: string | null;
  due_time: string | null;
  reminder_at: string | null;
  done_at: string | null;
  parent_id: string | null;
  project_id: string | null;
  stage_id: string | null;
  goal_id: string | null;
  recurrence: "daily" | "weekdays" | "weekly" | "monthly" | null;
  estimate_min: number | null;
  position: number;
}

export interface CalendarEvent extends Base {
  title: string;
  start_at: string;
  end_at: string | null;
  all_day: boolean;
  location: string | null;
  area: Area;
  notes: string | null;
  reminder_min: number | null;
  recurrence: "daily" | "weekly" | "monthly" | "yearly" | null;
  recurrence_until: string | null;
  project_id: string | null;
}

export interface Habit extends Base {
  name: string;
  icon: string;
  color: string;
  target_count: number;
  unit: string | null;
  days: number[];
  weekly_target: number | null;
  reminder_time: string | null;
  goal_id: string | null;
  archived: boolean;
  position: number;
}
export interface HabitLog extends Base {
  habit_id: string;
  date: string;
  count: number;
}

export interface StudyPlan extends Base {
  subject: string;
  category: string;
  goal: string | null;
  target_date: string | null;
  weekly_minutes_target: number | null;
  status: "active" | "paused" | "done";
  notes: string | null;
  goal_id: string | null;
}
export interface StudyItem extends Base {
  plan_id: string;
  title: string;
  kind: "topic" | "material" | "exercise" | "link";
  url: string | null;
  notes: string | null;
  done: boolean;
  position: number;
}
export interface TimeEntry extends Base {
  label: string;
  kind: "timer" | "pomodoro" | "manual";
  started_at: string;
  ended_at: string;
  duration_sec: number;
  task_id: string | null;
  project_id: string | null;
  study_plan_id: string | null;
}

export interface Job extends Base {
  company: string;
  role: string;
  salary: number | null;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
  schedule_type: "5x2" | "6x1" | "12x36" | "custom";
  work_days: number[];
  cycle_start: string | null;
  start_time: string | null;
  end_time: string | null;
  break_min: number;
  daily_hours: number;
  monthly_hours: number;
  overtime_pct: number;
  holiday_pct: number;
  night_pct: number;
  night_start: string;
  night_end: string;
  benefits: { name: string; value: number }[];
  notes: string | null;
}
export interface SalaryHistory extends Base {
  job_id: string | null;
  date: string;
  amount: number;
  note: string | null;
}
export type WorkLogKind = "work" | "day_off" | "vacation" | "holiday" | "holiday_work" | "sick" | "absence" | "comp_off";
export interface WorkLog extends Base {
  job_id: string;
  date: string;
  kind: WorkLogKind;
  clock_in: string | null;
  clock_out: string | null;
  break_min: number;
  note: string | null;
}
export interface Experience extends Base {
  company: string;
  role: string;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
  description: string | null;
}
export interface Skill extends Base {
  name: string;
  category: "technical" | "soft" | "language" | "tool";
  level: number;
  target_level: number | null;
}
export interface Certificate extends Base {
  name: string;
  issuer: string | null;
  issued_on: string | null;
  expires_on: string | null;
  hours: number | null;
  url: string | null;
  file_path: string | null;
}
export interface ResumeProfile {
  user_id: string;
  full_name: string | null;
  headline: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  summary: string | null;
  education: { course: string; institution: string; start?: string; end?: string }[];
  languages: { language: string; level: string }[];
  links: { title: string; url: string }[];
  updated_at?: string;
}
export interface Application extends Base {
  company: string;
  role: string;
  status: "saved" | "applied" | "interview" | "test" | "offer" | "accepted" | "rejected" | "withdrawn";
  applied_on: string | null;
  link: string | null;
  salary_offer: number | null;
  benefits_value: number | null;
  commute_min: number | null;
  weekly_hours: number | null;
  work_model: "onsite" | "hybrid" | "remote" | null;
  next_step: string | null;
  next_step_date: string | null;
  notes: string | null;
}
export interface InterviewAnswer extends Base {
  question_key: string;
  question: string;
  answer: string;
  self_rating: number | null;
}

export interface HealthProfile {
  user_id: string;
  birth_date: string | null;
  sex: "male" | "female" | null;
  height_cm: number | null;
  goal: "lose_fat" | "gain_muscle" | "maintain" | "conditioning" | null;
  activity_level: "sedentary" | "light" | "moderate" | "active" | "very_active" | null;
  training_days_week: number | null;
  physical_job: boolean;
  kcal_target: number | null;
  protein_target: number | null;
  carbs_target: number | null;
  fat_target: number | null;
  water_target_ml: number | null;
  updated_at?: string;
}
export interface BodyMeasurement extends Base {
  date: string;
  weight_kg: number | null;
  body_fat_pct: number | null;
  waist_cm: number | null;
  chest_cm: number | null;
  hip_cm: number | null;
  arm_cm: number | null;
  thigh_cm: number | null;
  notes: string | null;
}
export interface ProgressPhoto extends Base {
  date: string;
  path: string;
  pose: "front" | "side" | "back" | "other" | null;
  note: string | null;
}
export interface Exercise extends Base {
  name: string;
  muscle_group: string;
  equipment: string | null;
  notes: string | null;
}
export interface WorkoutPlan extends Base {
  name: string;
  description: string | null;
  days: number[];
  active: boolean;
  position: number;
}
export interface WorkoutPlanItem extends Base {
  plan_id: string;
  exercise_id: string;
  sets: number;
  reps: string;
  load_kg: number | null;
  rest_sec: number;
  notes: string | null;
  position: number;
}
export interface WorkoutSession extends Base {
  plan_id: string | null;
  name: string;
  date: string;
  started_at: string | null;
  ended_at: string | null;
  rpe: number | null;
  notes: string | null;
}
export interface WorkoutSet extends Base {
  session_id: string;
  exercise_id: string;
  set_number: number;
  reps: number;
  load_kg: number;
  rpe: number | null;
}
export interface Food extends Base {
  name: string;
  portion_g: number;
  portion_label: string | null;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  source: "user" | "reference" | "label";
}
export type MealType = "breakfast" | "morning_snack" | "lunch" | "afternoon_snack" | "dinner" | "supper" | "other";
export interface Meal extends Base {
  date: string;
  meal_type: MealType;
  food_id: string | null;
  name: string;
  quantity_g: number | null;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  source: "user" | "reference" | "label" | "estimate";
}
export interface WaterLog extends Base {
  date: string;
  ml: number;
}

export interface LessonProgress extends Base {
  language: "en" | "es";
  lesson_key: string;
  best_score: number;
  last_score: number;
  attempts: number;
  completed_at: string;
}
export interface Flashcard extends Base {
  deck: string;
  language: "en" | "es" | "pt" | null;
  front: string;
  back: string;
  example: string | null;
  ease: number;
  interval_days: number;
  repetitions: number;
  lapses: number;
  due_date: string;
  last_reviewed_at: string | null;
}
export interface LanguageMistake extends Base {
  language: "en" | "es";
  context: string | null;
  prompt: string;
  expected: string;
  answer: string | null;
  explanation: string | null;
  reviewed: boolean;
}

export interface Folder extends Base {
  name: string;
  parent_id: string | null;
  color: string;
  position: number;
}
export type NoteKind = "note" | "idea" | "knowledge" | "link" | "book" | "summary" | "learning" | "reference" | "future_project" | "procedure";
export interface Note extends Base {
  title: string;
  content: string;
  kind: NoteKind;
  folder_id: string | null;
  tags: string[];
  favorite: boolean;
  pinned: boolean;
  archived: boolean;
  url: string | null;
  project_id: string | null;
}
export interface NoteVersion extends Base {
  note_id: string;
  title: string;
  content: string;
}
export interface NoteLink extends Base {
  from_note_id: string;
  to_note_id: string;
}
export interface StoredFile extends Base {
  name: string;
  path: string;
  mime: string;
  size_bytes: number;
  note_id: string | null;
  project_id: string | null;
}
export interface Prompt extends Base {
  title: string;
  content: string;
  category: string | null;
  tags: string[];
  favorite: boolean;
  project_id: string | null;
  version: number;
}
export interface PromptVersion extends Base {
  prompt_id: string;
  version: number;
  title: string;
  content: string;
}

export interface AppNotification extends Base {
  kind: string;
  title: string;
  body: string;
  link: string | null;
  due_at: string | null;
  read_at: string | null;
  pushed_at: string | null;
  dedupe_key: string | null;
}

export interface SearchResult {
  kind: string;
  id: string;
  title: string;
  snippet: string;
  link: string;
  rank: number;
}
