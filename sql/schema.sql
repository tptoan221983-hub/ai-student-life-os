-- AI Student Life OS: thiết kế cơ sở dữ liệu PostgreSQL cho bản thương mại nhiều người dùng.
-- Cần PostgreSQL 15 trở lên, phần mở rộng pgvector và btree_gist.
-- Nguyên tắc:
--   1. Mọi bảng dữ liệu cá nhân có user_id. Khóa ngoại luôn là khóa kép (user_id, xxx_id),
--      nên bản ghi của người này không thể trỏ sang bản ghi của người khác.
--   2. Row Level Security bật cho mọi bảng có user_id: thiếu điều kiện lọc trong mã cũng không lộ dữ liệu.
--   3. Agent AI dùng vai trò riêng (slos_agent): đọc dữ liệu học, chỉ thêm được đề xuất, nhật ký, ghi nhớ và hội thoại.
--      Hạn nộp, lịch thi, điểm chỉ đổi khi sinh viên bấm xác nhận.

create extension if not exists vector;
create extension if not exists btree_gist;

-- ============ Kiểu dữ liệu ============
create type course_status   as enum ('active', 'done', 'withdrawn');
create type task_type       as enum ('hw', 'group', 'big', 'report', 'talk', 'quiz', 'midterm', 'final', 'personal');
create type task_status     as enum ('todo', 'doing', 'review', 'done');
create type event_kind      as enum ('class', 'exam', 'work', 'personal');
create type session_kind    as enum ('learn', 'review', 'mock', 'task');
-- missed: buổi đã lỡ mà nội dung đã được xếp vào kế hoạch mới, chỉ còn để xem lại; không tính là đang chậm.
create type session_status  as enum ('planned', 'done', 'skipped', 'waiting', 'missed');
create type doc_category    as enum ('syllabus', 'textbook', 'slide', 'exercise', 'exam', 'report', 'note', 'reference');
create type question_type   as enum ('mcq', 'essay', 'fill', 'tf', 'calc', 'apply', 'case');
create type question_origin as enum ('doc', 'ai');
create type progress_state  as enum ('new', 'learning', 'done');
create type proposal_state  as enum ('pending', 'accepted', 'rejected', 'expired');
create type attendance_kind as enum ('absent', 'late', 'excused');
create type prereq_kind     as enum ('tq', 'ht', 'sh');                         -- tiên quyết, học trước, song hành
create type agent_name      as enum ('academic', 'planner', 'tutor', 'exam', 'gpa', 'schedule', 'notify', 'analytics', 'assistant');

-- Người dùng của phiên hiện tại. API gọi: set local app.user_id = '<uuid>' ở đầu mỗi giao dịch.
create function app_user_id() returns uuid language sql stable
  as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

create function touch_updated_at() returns trigger language plpgsql
  as $$ begin new.updated_at := now(); return new; end $$;

-- ============ 1. Tài khoản ============
create table users (
  id             uuid primary key default gen_random_uuid(),
  email          text not null,
  password_hash  text,                                   -- Argon2id; null khi chỉ đăng nhập bằng Google
  google_sub     text unique,
  email_verified boolean not null default false,
  role           text not null default 'student' check (role in ('student', 'admin')),
  created_at     timestamptz not null default now(),
  deleted_at     timestamptz,                            -- xóa mềm 30 ngày rồi xóa hẳn
  check (password_hash is not null or google_sub is not null)
);
create unique index users_email_key on users (lower(email));

create table profiles (
  user_id        uuid primary key references users on delete cascade,
  display_name   text not null default '',
  school         text not null default '',
  major          text not null default '',
  timezone       text not null default 'Asia/Ho_Chi_Minh',
  target_gpa     numeric(3,2) check (target_gpa between 0 and 4),
  target_grad_gpa numeric(3,2) check (target_grad_gpa between 0 and 4),
  grad_credits   numeric(5,1) check (grad_credits > 0),
  prior_credits  numeric(5,1) check (prior_credits >= 0),  -- phần đã học trước khi dùng app
  prior_gpa4     numeric(3,2) check (prior_gpa4 between 0 and 4),
  current_semester_id uuid,
  weekly_goal_minutes int check (weekly_goal_minutes between 30 and 6000),  -- null là chưa đặt mục tiêu
  settings       jsonb not null default '{}',              -- giao diện, Pomodoro, giờ rảnh, trần giờ học
  ai_training_consent boolean not null default false,      -- mặc định không cho dùng tài liệu để huấn luyện
  updated_at     timestamptz not null default now()
);

-- Google Drive, Gmail, Google Lịch: mỗi dịch vụ xin quyền riêng, chỉ quyền đọc (trừ Lịch), thu hồi được từng cái.
create table connected_accounts (
  user_id        uuid not null references users on delete cascade,
  service        text not null check (service in ('google_drive', 'gmail', 'google_calendar')),
  scopes         text[] not null check (cardinality(scopes) > 0),
  refresh_token  bytea not null,                           -- mã hóa trước khi ghi, khóa giữ ở dịch vụ quản lý khóa
  connected_at   timestamptz not null default now(),
  primary key (user_id, service)
);

-- Quy chế điểm do sinh viên cấu hình, không giả định mọi trường giống nhau.
create table grading_schemes (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references users on delete cascade,
  name           text not null,
  bands          jsonb not null,                           -- [{"min":8.5,"letter":"A","gp":4}, ...] giảm dần
  component_step numeric(3,2) not null default 0,          -- 0 là không làm tròn điểm thành phần
  total_digits   smallint not null default 1 check (total_digits between 0 and 3),
  gpa_digits     smallint not null default 2 check (gpa_digits between 1 and 3),
  pass_min       numeric(4,2) not null default 4 check (pass_min between 0 and 10),
  retake_rule    text not null default 'best' check (retake_rule in ('best', 'last')),
  unique (user_id, id)
);

create table semesters (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  name        text not null,
  starts_on   date,
  ends_on     date,
  sort_order  int not null default 1,
  scheme_id   uuid,
  unique (user_id, id),
  foreign key (user_id, scheme_id) references grading_schemes (user_id, id) on delete set null (scheme_id),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
alter table profiles add foreign key (user_id, current_semester_id) references semesters (user_id, id) on delete set null (current_semester_id);

-- ============ 2. Môn học và cấu trúc kiến thức ============
create table courses (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users on delete cascade,
  semester_id   uuid not null,
  name          text not null,
  code          text not null default '',
  credits       numeric(4,1) not null check (credits >= 0),
  credits_confirmed boolean not null default true,         -- false: số tạm, phải cảnh báo khi tính GPA
  teacher       text not null default '',
  level         smallint not null default 3 check (level between 1 and 5),       -- nền tảng tự khai
  difficulty    smallint not null default 3 check (difficulty between 1 and 5),
  target_score  numeric(4,2) check (target_score between 0 and 10),
  final_score   numeric(4,2) check (final_score between 0 and 10),               -- khi chỉ biết điểm tổng kết
  final_letter  text,                                      -- khi bảng điểm chỉ ghi điểm chữ, không tự quy ra số
  source        text not null default 'manual' check (source in ('manual', 'ai', 'transcript')),
  count_in_gpa  boolean not null default true,
  status        course_status not null default 'active',
  color         smallint not null default 0,
  created_at    timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, semester_id) references semesters (user_id, id) on delete restrict,
  check (final_score is null or final_letter is null)
);
create index on courses (user_id, semester_id);

create table documents (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users on delete cascade,
  course_id     uuid,
  semester_id   uuid,
  name          text not null,
  category      doc_category not null default 'reference',
  category_by   text not null default 'rule' check (category_by in ('rule', 'ai', 'user')),
  unit          text not null default 'pdf' check (unit in ('pdf', 'docx', 'part', 'pptx', 'xlsx', 'img')),
  page_count    int not null default 0,
  tags          text[] not null default '{}',
  is_favorite   boolean not null default false,
  is_important  boolean not null default false,
  current_version int not null default 1,
  analyzed_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, course_id) references courses (user_id, id) on delete set null (course_id),
  foreign key (user_id, semester_id) references semesters (user_id, id) on delete set null (semester_id)
);
create index on documents (user_id, course_id, category);
create index on documents using gin (tags);

create table document_versions (
  document_id  uuid not null,
  user_id      uuid not null references users on delete cascade,
  version      int not null,
  storage_key  text not null unique,                       -- khóa đối tượng S3, tải qua đường dẫn ký hạn ngắn
  mime_type    text not null,
  size_bytes   bigint not null check (size_bytes between 1 and 52428800),
  sha256       bytea not null,
  created_at   timestamptz not null default now(),
  primary key (document_id, version),
  foreign key (user_id, document_id) references documents (user_id, id) on delete cascade
);

-- Đoạn văn bản theo trang, dùng cho tìm toàn văn, tìm ngữ nghĩa và dẫn nguồn.
create table document_chunks (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references users on delete cascade,
  document_id  uuid not null,
  version      int not null,
  course_id    uuid,                                       -- lặp lại để lọc theo môn trước khi tìm, không lẫn môn
  page         int not null check (page >= 1),
  section      text,                                       -- chương, mục
  content      text not null,
  search       tsvector generated always as (to_tsvector('simple', content)) stored,
  embedding    vector(1024),
  foreign key (user_id, document_id) references documents (user_id, id) on delete cascade,
  foreign key (user_id, course_id) references courses (user_id, id) on delete set null (course_id)
);
create index on document_chunks (user_id, document_id, page);
create index on document_chunks using gin (search);
create index on document_chunks using hnsw (embedding vector_cosine_ops);

create table course_syllabi (
  course_id    uuid primary key,
  user_id      uuid not null references users on delete cascade,
  document_id  uuid,
  goals        jsonb not null default '[]',
  outcomes     jsonb not null default '[]',                -- [{"code":"L1","text":"...","page":3}]
  exam_format  text,
  absence_rule text,                                       -- câu quy định vắng học, chép nguyên văn từ đề cương
  references_  jsonb not null default '[]',
  missing      text[] not null default '{}',               -- mục không thấy trong đề cương, không tự điền
  approved_at  timestamptz,                                -- null là bản nháp AI, chưa được sinh viên duyệt
  foreign key (user_id, course_id) references courses (user_id, id) on delete cascade,
  foreign key (user_id, document_id) references documents (user_id, id) on delete set null (document_id)
);

create table course_chapters (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  course_id   uuid not null,
  no          int not null,
  title       text not null,
  unique (user_id, id),
  unique (course_id, no),
  foreign key (user_id, course_id) references courses (user_id, id) on delete cascade
);
create table chapter_relations (
  user_id     uuid not null references users on delete cascade,
  from_id     uuid not null,
  to_id       uuid not null,
  why         text not null default '',
  primary key (from_id, to_id),
  check (from_id <> to_id),
  foreign key (user_id, from_id) references course_chapters (user_id, id) on delete cascade,
  foreign key (user_id, to_id)   references course_chapters (user_id, id) on delete cascade
);

create table course_topics (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  chapter_id  uuid not null,
  position    int not null,
  title       text not null,
  minutes     int not null default 60 check (minutes between 15 and 600),
  priority    smallint not null default 2 check (priority between 1 and 3),
  why         text not null default '',                    -- căn cứ xếp trọng tâm
  prerequisites text[] not null default '{}',
  unique (user_id, id),
  unique (chapter_id, position),
  foreign key (user_id, chapter_id) references course_chapters (user_id, id) on delete cascade
);
create table topic_items (                                  -- khái niệm, công thức, bài tập kèm nguồn
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  topic_id    uuid not null,
  kind        text not null check (kind in ('concept', 'formula', 'exercise')),
  label       text not null default '',
  content     text not null,
  document_id uuid,
  page        int,
  verified    boolean not null default false,              -- đã đối chiếu khớp với chữ trong trang
  foreign key (user_id, topic_id) references course_topics (user_id, id) on delete cascade,
  foreign key (user_id, document_id) references documents (user_id, id) on delete set null (document_id)
);
create index on topic_items (user_id, topic_id);
create table topic_sources (
  user_id     uuid not null references users on delete cascade,
  topic_id    uuid not null,
  document_id uuid not null,
  page_from   int not null,
  page_to     int not null,
  primary key (topic_id, document_id, page_from),
  check (page_to >= page_from),
  foreign key (user_id, topic_id) references course_topics (user_id, id) on delete cascade,
  foreign key (user_id, document_id) references documents (user_id, id) on delete cascade
);

create table learning_progress (
  user_id     uuid not null references users on delete cascade,
  topic_id    uuid not null,
  state       progress_state not null default 'new',
  mastery     smallint check (mastery between 0 and 100),
  correct     int not null default 0,
  wrong       int not null default 0,
  last_on     date,
  primary key (user_id, topic_id),
  foreign key (user_id, topic_id) references course_topics (user_id, id) on delete cascade
);

-- ============ 3. Lịch, giờ bận, việc và hạn ============
create table timetables (                                   -- lịch chính thức và lịch cá nhân
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  course_id   uuid,
  kind        event_kind not null,
  title       text not null,
  room        text not null default '',
  teacher     text not null default '',
  on_date     date,                                        -- một lần
  weekdays    smallint[],                                  -- lặp: 1 là Thứ Hai … 7 là Chủ Nhật
  valid_from  date,
  valid_to    date,
  every_weeks smallint not null default 1 check (every_weeks between 1 and 4),
  starts_at   time not null,
  ends_at     time not null,
  hourly_wage numeric(12,0),
  source      text not null default 'manual' check (source in ('manual', 'ai', 'ics', 'gmail')),
  ics_uid     text,                                        -- UID trong tệp .ics, để nhập lại không bị trùng
  unique (user_id, id),
  foreign key (user_id, course_id) references courses (user_id, id) on delete cascade,
  check ((on_date is not null) <> (weekdays is not null)),
  check (weekdays is null or (valid_from is not null and weekdays <@ array[1,2,3,4,5,6,7]::smallint[]))
);
create index on timetables (user_id, on_date);
create index on timetables (user_id, ics_uid) where ics_uid is not null;
create table timetable_exceptions (                         -- bỏ hoặc dời riêng một buổi trong chuỗi
  timetable_id uuid not null,
  user_id      uuid not null references users on delete cascade,
  original_on  date not null,
  moved_to     date,
  starts_at    time,
  ends_at      time,
  primary key (timetable_id, original_on),
  foreign key (user_id, timetable_id) references timetables (user_id, id) on delete cascade
);
-- Chuyên cần: chỉ ghi buổi vắng, trễ hoặc có phép. Buổi không có dòng nào là có mặt.
create table attendance (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  course_id   uuid not null,
  on_date     date not null,
  starts_at   time not null,
  ends_at     time not null,
  kind        attendance_kind not null,
  marked_at   timestamptz not null default now(),
  unique (course_id, on_date, starts_at),
  foreign key (user_id, course_id) references courses (user_id, id) on delete cascade
);
create table attendance_rules (                             -- mức cấm thi, chỉ có khi sinh viên đã xác nhận
  course_id     uuid primary key,
  user_id       uuid not null references users on delete cascade,
  is_percent    boolean not null,                          -- true: phần trăm thời lượng, false: số buổi
  max_absent    numeric(4,1) not null check (max_absent > 0),
  late_counts   numeric(3,2) not null default 0 check (late_counts between 0 and 1),       -- một lần trễ tính mấy buổi vắng
  excused_counts numeric(3,2) not null default 1 check (excused_counts between 0 and 1),
  total_sessions int check (total_sessions between 1 and 200),                             -- null: đếm từ thời khóa biểu
  foreign key (user_id, course_id) references courses (user_id, id) on delete cascade,
  check (not is_percent or max_absent <= 100)
);
create table busy_times (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  title       text not null default 'Bận',
  is_flexible boolean not null default false,
  on_date     date,
  weekdays    smallint[],
  valid_from  date,
  valid_to    date,
  starts_at   time not null,
  ends_at     time not null,
  check ((on_date is not null) <> (weekdays is not null))
);
create index on busy_times (user_id, on_date);

create table projects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  course_id   uuid,
  name        text not null,
  goal        text not null default '',
  due_on      date,
  members     jsonb not null default '[]',                 -- [{"name":"Lan","role":"làm slide"}]
  unique (user_id, id),
  foreign key (user_id, course_id) references courses (user_id, id) on delete set null (course_id)
);
create table tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  course_id   uuid,
  project_id  uuid,
  type        task_type not null default 'hw',
  title       text not null check (length(trim(title)) > 0),
  description text not null default '',
  priority    smallint not null default 2 check (priority between 1 and 3),
  status      task_status not null default 'todo',
  est_minutes int not null default 60 check (est_minutes between 0 and 10000),
  spent_minutes int not null default 0,
  assignees   text[] not null default '{}',
  source      text not null default 'manual' check (source in ('manual', 'ai', 'ics', 'gmail')),
  ics_uid     text,
  created_at  timestamptz not null default now(),
  done_at     timestamptz,
  unique (user_id, id),
  foreign key (user_id, course_id) references courses (user_id, id) on delete set null (course_id),
  foreign key (user_id, project_id) references projects (user_id, id) on delete set null (project_id),
  check ((status = 'done') = (done_at is not null))
);
create index on tasks (user_id, status);
create unique index tasks_ics_key on tasks (user_id, ics_uid) where ics_uid is not null;
create table task_documents (
  user_id     uuid not null references users on delete cascade,
  task_id     uuid not null,
  document_id uuid not null,
  primary key (task_id, document_id),
  foreign key (user_id, task_id) references tasks (user_id, id) on delete cascade,
  foreign key (user_id, document_id) references documents (user_id, id) on delete cascade
);
-- Mốc chính thức: hạn nộp và lịch thi. Tách riêng để giữ lịch sử thay đổi và chặn agent sửa.
create table deadlines (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  task_id     uuid,
  course_id   uuid,
  kind        text not null check (kind in ('task', 'midterm', 'final')),
  due_at      timestamptz not null,
  has_time    boolean not null default true,               -- false: trường mới công bố ngày, chưa có giờ
  minutes     int check (minutes between 10 and 600),
  room        text not null default '',
  is_official boolean not null default true,
  remind_before int check (remind_before between 0 and 20160), -- nhắc riêng trước bao nhiêu phút, 0 là đúng giờ; null là theo cài đặt chung
  replaced_by uuid,                                        -- gia hạn tạo dòng mới, dòng cũ giữ lại
  created_at  timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, replaced_by) references deadlines (user_id, id) on delete set null (replaced_by),
  foreign key (user_id, task_id) references tasks (user_id, id) on delete cascade,
  foreign key (user_id, course_id) references courses (user_id, id) on delete cascade,
  check (num_nonnulls(task_id, course_id) >= 1),
  check (has_time or remind_before is null)                -- chưa có giờ thì không hẹn giờ nhắc được
);
create index on deadlines (user_id, due_at) where replaced_by is null;
-- Phạm vi của kỳ thi trong học kỳ. Không có dòng nào: sinh viên chưa khai, kế hoạch chỉ được tạm tính và phải ghi rõ.
create table deadline_chapters (
  user_id     uuid not null references users on delete cascade,
  deadline_id uuid not null,
  chapter_id  uuid not null,
  primary key (deadline_id, chapter_id),
  foreign key (user_id, deadline_id) references deadlines (user_id, id) on delete cascade,
  foreign key (user_id, chapter_id)  references course_chapters (user_id, id) on delete cascade
);

-- Thư đã quét: chỉ giữ mã thư để lần sau không đọc lại. Không lưu nội dung thư.
create table mail_seen (
  user_id     uuid not null references users on delete cascade,
  thread_id   text not null,
  seen_at     timestamptz not null default now(),
  primary key (user_id, thread_id)
);

-- ============ 4. Kế hoạch học ============
create table study_plans (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  starts_on   date not null,
  ends_on     date not null,
  config      jsonb not null,                              -- giờ rảnh, trần mỗi ngày, độ dài buổi, ngày ôn dự phòng
  total_minutes int not null default 0,
  shortages   jsonb not null default '[]',                 -- môn hoặc việc không đủ giờ
  approved_at timestamptz,                                 -- chỉ có hiệu lực khi sinh viên duyệt
  replaced_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (user_id, id),
  check (ends_on >= starts_on)
);
create unique index one_active_plan on study_plans (user_id) where approved_at is not null and replaced_at is null;
create table study_sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  plan_id     uuid,
  course_id   uuid,
  chapter_id  uuid,
  task_id     uuid,
  exam_id     uuid,                                        -- buổi ôn cho kỳ thi nào trong học kỳ, null là ôn cuối kỳ
  kind        session_kind not null,
  on_date     date not null,
  start_min   smallint not null check (start_min between 0 and 1439),
  end_min     smallint not null check (end_min between 1 and 1440),
  part        smallint,
  parts       smallint,
  status      session_status not null default 'planned',
  is_extra    boolean not null default false,              -- buổi ôn thêm phần yếu
  is_pinned   boolean not null default false,              -- sinh viên tự đặt giờ: lập lại kế hoạch thì giữ nguyên
  is_late     boolean not null default false,              -- giờ làm bù cho việc đã quá hạn
  quiz_ok     smallint,
  quiz_total  smallint,
  done_at     timestamptz,
  slot        int4range generated always as (int4range(start_min, end_min)) stored,
  unique (user_id, id),
  foreign key (user_id, plan_id)    references study_plans (user_id, id) on delete set null (plan_id),
  foreign key (user_id, course_id)  references courses (user_id, id) on delete cascade,
  foreign key (user_id, chapter_id) references course_chapters (user_id, id) on delete set null (chapter_id),
  foreign key (user_id, task_id)    references tasks (user_id, id) on delete cascade,
  foreign key (user_id, exam_id)    references deadlines (user_id, id) on delete set null (exam_id),
  check (end_min > start_min),
  check (exam_id is null or kind in ('review', 'mock')),
  check ((kind = 'task') = (task_id is not null))
);
create index on study_sessions (user_id, on_date);
create table session_topics (
  user_id     uuid not null references users on delete cascade,
  session_id  uuid not null,
  topic_id    uuid not null,
  role        text not null default 'main' check (role in ('main', 'review')),
  primary key (session_id, topic_id),
  foreign key (user_id, session_id) references study_sessions (user_id, id) on delete cascade,
  foreign key (user_id, topic_id)   references course_topics (user_id, id) on delete cascade
);
-- Hai buổi còn hiệu lực của cùng một người không được đè giờ nhau. Kiểm tra ở cuối giao dịch,
-- nên dời cả chuỗi buổi (buổi này thế chỗ buổi kia) vẫn thực hiện được.
alter table study_sessions add constraint sessions_no_overlap
  exclude using gist (user_id with =, on_date with =, slot with &&) where (status in ('planned', 'done'))
  deferrable initially deferred;

create table pomodoro_sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  session_id  uuid,
  course_id   uuid,
  topic_id    uuid,
  started_at  timestamptz not null,
  minutes     int not null check (minutes between 1 and 600),
  kind        text not null default 'focus' check (kind in ('focus', 'manual', 'self', 'oral')), -- đồng hồ, đánh dấu đã học, tự ghi, vấn đáp
  note        text not null default '',
  foreign key (user_id, session_id) references study_sessions (user_id, id) on delete set null (session_id),
  foreign key (user_id, course_id)  references courses (user_id, id) on delete cascade,
  foreign key (user_id, topic_id)   references course_topics (user_id, id) on delete set null (topic_id)
);
create index on pomodoro_sessions (user_id, started_at);

-- ============ 5. Điểm ============
create table grades (                                       -- từng cột điểm thành phần
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  course_id   uuid not null,
  name        text not null,
  weight      numeric(5,2) not null check (weight > 0 and weight <= 100),
  score       numeric(4,2) check (score between 0 and 10), -- null là chưa có điểm, không phải 0
  position    smallint not null default 0,
  foreign key (user_id, course_id) references courses (user_id, id) on delete cascade
);
create index on grades (user_id, course_id);
create table gpa_history (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references users on delete cascade,
  semester_id uuid not null,
  gpa4        numeric(3,2) not null check (gpa4 between 0 and 4),
  gpa10       numeric(4,2) not null check (gpa10 between 0 and 10),
  credits     numeric(5,1) not null,
  missing     int not null default 0,                      -- số môn chưa đủ điểm tại thời điểm tính
  recorded_at timestamptz not null default now(),
  foreign key (user_id, semester_id) references semesters (user_id, id) on delete cascade
);
create index on gpa_history (user_id, semester_id, recorded_at);

-- Chương trình đào tạo, để xét lộ trình tốt nghiệp. Môn đã đạt suy ra từ courses, không chép sang đây.
create table curricula (
  user_id       uuid primary key references users on delete cascade,
  name          text not null default '',
  total_credits numeric(5,1) check (total_credits > 0),    -- null: tính theo tổng yêu cầu của các nhóm
  updated_at    timestamptz not null default now()
);
create table curriculum_groups (                            -- nhóm tự chọn cần tối thiểu bao nhiêu tín chỉ
  user_id     uuid not null references users on delete cascade,
  name        text not null,
  min_credits numeric(5,1) not null check (min_credits >= 0),
  primary key (user_id, name)
);
create table curriculum_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  code        text not null default '',
  name        text not null check (length(trim(name)) > 0),
  credits     numeric(4,1) not null check (credits >= 0),
  term        smallint check (term between 1 and 20),      -- học kỳ khuyến nghị
  is_required boolean not null default true,
  group_name  text not null default '',
  equivalents text[] not null default '{}',                -- mã môn thay thế được trường công nhận
  is_waived   boolean not null default false,              -- được miễn
  unique (user_id, id)
);
create unique index curriculum_code_key on curriculum_items (user_id, upper(code)) where code <> '';
create table curriculum_prerequisites (                     -- giữ mã môn, vì môn điều kiện có thể nằm ngoài chương trình
  user_id     uuid not null references users on delete cascade,
  item_id     uuid not null,
  needs_code  text not null,
  kind        prereq_kind not null default 'tq',
  primary key (item_id, needs_code),
  foreign key (user_id, item_id) references curriculum_items (user_id, id) on delete cascade
);
create table graduation_conditions (                        -- chuẩn ngoại ngữ, quân sự, thể chất, ngày công tác xã hội
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  title       text not null,
  is_done     boolean not null default false
);

-- ============ 6. Học và luyện đề ============
create table notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  course_id   uuid,
  topic_id    uuid,
  document_id uuid,
  title       text not null default '',
  body        text not null default '',
  is_starred  boolean not null default false,
  source      text not null default 'user' check (source in ('user', 'tutor')),
  search      tsvector generated always as (to_tsvector('simple', title || ' ' || body)) stored,
  updated_at  timestamptz not null default now(),
  foreign key (user_id, course_id)   references courses (user_id, id) on delete cascade,
  foreign key (user_id, topic_id)    references course_topics (user_id, id) on delete set null (topic_id),
  foreign key (user_id, document_id) references documents (user_id, id) on delete set null (document_id)
);
create index on notes using gin (search);
create table flashcards (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  course_id   uuid not null,
  topic_id    uuid,
  front       text not null,
  back        text not null,
  document_id uuid,
  page        int,
  ease        numeric(4,2) not null default 2.5 check (ease >= 1.3),
  interval_days int not null default 0,
  repetitions int not null default 0,
  lapses      int not null default 0,
  due_on      date,                                        -- null là thẻ mới
  unique (user_id, id),
  foreign key (user_id, course_id)   references courses (user_id, id) on delete cascade,
  foreign key (user_id, topic_id)    references course_topics (user_id, id) on delete set null (topic_id),
  foreign key (user_id, document_id) references documents (user_id, id) on delete set null (document_id)
);
create index on flashcards (user_id, due_on);

create table review_sheets (                                -- phần tóm tắt trọng tâm của phiếu ôn thi, mỗi môn một bản
  course_id   uuid primary key,
  user_id     uuid not null references users on delete cascade,
  body        text not null,
  is_cut      boolean not null default false,              -- tóm tắt bị ngắt giữa chừng, phải báo cho sinh viên
  created_at  timestamptz not null default now(),
  foreign key (user_id, course_id) references courses (user_id, id) on delete cascade
);

create table exams (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  course_id   uuid not null,
  title       text not null,
  is_mock     boolean not null default false,
  is_shared   boolean not null default false,              -- nhận từ bạn cùng nhóm
  level       smallint not null default 2 check (level between 1 and 5),
  minutes     int check (minutes between 1 and 600),       -- null là không giới hạn
  retry_of    uuid,                                        -- đề luyện lại từ câu sai của đề này
  created_at  timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, course_id) references courses (user_id, id) on delete cascade,
  foreign key (user_id, retry_of) references exams (user_id, id) on delete set null (retry_of)
);
create table questions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  exam_id     uuid not null,
  topic_id    uuid,
  position    int not null,
  type        question_type not null,
  level       smallint not null check (level between 1 and 4),
  origin      question_origin not null default 'ai',       -- trích từ tài liệu hay AI tự soạn
  body        text not null,
  options     jsonb,                                       -- 4 phương án kèm giải thích đúng, sai
  answer      jsonb not null,
  steps       jsonb not null default '[]',
  rubric      jsonb not null default '[]',                 -- [{"criterion":"...","points":0.5}]
  marking_guide text not null default '',
  document_id uuid,
  page        int,
  unique (user_id, id),
  unique (exam_id, position),
  foreign key (user_id, exam_id)     references exams (user_id, id) on delete cascade,
  foreign key (user_id, topic_id)    references course_topics (user_id, id) on delete set null (topic_id),
  foreign key (user_id, document_id) references documents (user_id, id) on delete set null (document_id),
  check (type not in ('mcq', 'apply') or jsonb_array_length(options) = 4),
  check (origin = 'ai' or (document_id is not null and page is not null))
);
create table exam_attempts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  exam_id     uuid not null,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  score10     numeric(4,2) check (score10 between 0 and 10),
  points      numeric(6,2),
  max_points  numeric(6,2),
  pending     int not null default 0,                      -- câu tự luận chưa chấm được
  unique (user_id, id),
  foreign key (user_id, exam_id) references exams (user_id, id) on delete cascade
);
create table attempt_answers (
  user_id     uuid not null references users on delete cascade,
  attempt_id  uuid not null,
  question_id uuid not null,
  answer      jsonb,
  points      numeric(5,2),
  graded_by   text check (graded_by in ('rule', 'ai', 'user')),
  feedback    jsonb,
  primary key (attempt_id, question_id),
  foreign key (user_id, attempt_id)  references exam_attempts (user_id, id) on delete cascade,
  foreign key (user_id, question_id) references questions (user_id, id) on delete cascade
);

create table group_results (                                -- bài bạn trong nhóm gửi lại dưới dạng mã hoặc dòng đáp án
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  exam_id     uuid not null,
  member_name text not null check (length(trim(member_name)) > 0),
  answers     jsonb not null,
  seconds     int check (seconds >= 0),                    -- null: bản chữ, không đo giờ
  received_at timestamptz not null default now(),
  foreign key (user_id, exam_id) references exams (user_id, id) on delete cascade
);
create unique index group_results_member_key on group_results (exam_id, lower(member_name));

create table oral_sessions (                                -- một buổi vấn đáp: AI đọc câu hỏi, sinh viên trả lời bằng miệng hoặc gõ
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  course_id   uuid,                                        -- null: chủ đề tự ghi, hoặc môn đã xóa
  title       text not null check (length(trim(title)) > 0),
  source      text not null check (source in ('course', 'cards', 'free')),
  lang        text not null default 'vi' check (lang in ('vi', 'en')),
  level       smallint not null default 2 check (level between 1 and 3),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  minutes     int check (minutes between 1 and 600),
  unique (user_id, id),
  foreign key (user_id, course_id) references courses (user_id, id) on delete set null (course_id)
);
create index on oral_sessions (user_id, started_at desc);
create table oral_answers (                                 -- từng câu trong buổi; chỉ lưu chữ, không lưu âm thanh
  user_id     uuid not null references users on delete cascade,
  session_id  uuid not null,
  position    smallint not null check (position between 1 and 10),
  topic_id    uuid,
  card_id     uuid,                                        -- khi hỏi từ thẻ nhớ
  question    text not null,
  key_points  text[] not null check (cardinality(key_points) between 1 and 4),  -- các ý phải có
  model_answer text not null,
  said        text[] not null default '{}' check (cardinality(said) <= 2),      -- lần đầu và lần trả lời câu hỏi thêm
  hits        smallint[] not null default '{}' check (hits <@ array[1, 2, 3, 4]::smallint[]),  -- ý đã nói đúng, đếm từ 1
  verdict     text not null check (verdict in ('ok', 'near', 'no', 'skip')),
  graded_by   text not null default 'ai' check (graded_by in ('ai', 'user')),
  hinted      boolean not null default false,
  feedback    text not null default '',
  wrong       text not null default '',
  corrected   text not null default '',                    -- câu tiếng Anh đã sửa, khi luyện nói tiếng Anh
  document_id uuid,                                        -- null: AI tự soạn, không trích từ tài liệu
  page        int check (page > 0),
  primary key (session_id, position),
  foreign key (user_id, session_id)  references oral_sessions (user_id, id) on delete cascade,
  foreign key (user_id, topic_id)    references course_topics (user_id, id) on delete set null (topic_id),
  foreign key (user_id, card_id)     references flashcards (user_id, id) on delete set null (card_id),
  foreign key (user_id, document_id) references documents (user_id, id) on delete set null (document_id),
  check (document_id is null or page is not null)
);

-- ============ 7. Thông báo ============
create table notification_settings (
  user_id     uuid not null references users on delete cascade,
  type        text not null check (type in ('class', 'study', 'deadline', 'overdue', 'exam', 'doc', 'plan', 'review', 'conflict', 'risk')),
  enabled     boolean not null default true,
  lead_minutes int[] not null default '{}',
  channels    text[] not null default '{in_app}' check (channels <@ array['in_app', 'push', 'email']),
  primary key (user_id, type)
);
create table push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);
create table notifications (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references users on delete cascade,
  dedupe_key  text not null,                               -- một sự kiện chỉ nhắc một lần
  type        text not null,
  title       text not null,
  body        text not null default '',
  link        text,
  send_at     timestamptz not null default now(),
  sent_at     timestamptz,                                 -- chỉ ghi khi kênh gửi báo thành công
  failed      text,
  read_at     timestamptz,
  unique (user_id, dedupe_key)
);
create index on notifications (send_at) where sent_at is null and failed is null;
create index on notifications (user_id, read_at);

-- ============ 8. AI ============
create table ai_memory (                                    -- ghi nhớ dài hạn, tách theo từng môn
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  course_id   uuid,                                        -- null là ghi nhớ chung
  agent       agent_name not null,
  content     text not null check (length(content) <= 500),
  created_at  timestamptz not null default now(),
  foreign key (user_id, course_id) references courses (user_id, id) on delete cascade
);
create index on ai_memory (user_id, course_id);
create table ai_proposals (                                 -- agent chỉ đề xuất, sinh viên duyệt thì mới áp dụng
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  agent       agent_name not null,
  kind        text not null,                               -- plan, reschedule, course_structure, task...
  before      jsonb,
  after       jsonb not null,
  state       proposal_state not null default 'pending',
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  unique (user_id, id),
  check ((state = 'pending') = (decided_at is null))
);
create table ai_decisions (                                 -- nhật ký, không sửa không xóa
  id          bigint generated always as identity primary key,
  user_id     uuid not null references users on delete cascade,
  proposal_id uuid,
  agent       agent_name not null,
  action      text not null,
  detail      text not null default '',
  created_at  timestamptz not null default now(),
  foreign key (user_id, proposal_id) references ai_proposals (user_id, id) on delete set null (proposal_id)
);
create index on ai_decisions (user_id, created_at desc);
create table chat_messages (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references users on delete cascade,
  course_id   uuid,
  topic_id    uuid,
  role        text not null check (role in ('user', 'assistant')),
  mode        text not null default 'explain',             -- chế độ Tutor, hoặc 'assistant' cho trợ lý điều khiển app
  content     text not null,
  citations   jsonb not null default '[]',
  commands    jsonb not null default '[]' check (jsonb_typeof(commands) = 'array'), -- lệnh trợ lý viết ra ở lượt này
  results     jsonb not null default '[]' check (jsonb_typeof(results) = 'array'),  -- app đã làm được gì, chưa làm được gì
  proposal_id uuid,                                        -- điều phải hỏi sinh viên trước khi làm
  is_private  boolean not null default false,              -- có số liệu riêng (tiền, số đo, giấc ngủ): agent không đọc lại
  created_at  timestamptz not null default now(),
  foreign key (user_id, course_id) references courses (user_id, id) on delete cascade,
  foreign key (user_id, topic_id)  references course_topics (user_id, id) on delete cascade,
  foreign key (user_id, proposal_id) references ai_proposals (user_id, id) on delete set null (proposal_id)
);
create index on chat_messages (user_id, course_id, created_at);

-- ============ 9. Đời sống ============
create table transactions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  is_income   boolean not null default false,
  amount      numeric(14,0) not null check (amount > 0),
  category    text not null,
  on_date     date not null,
  note        text not null default ''
);
create index on transactions (user_id, on_date);
create table budgets (
  user_id     uuid not null references users on delete cascade,
  category    text not null,                               -- '*' là tổng cả tháng
  monthly     numeric(14,0) not null check (monthly > 0),
  primary key (user_id, category)
);
create table sleep_logs (
  user_id     uuid not null references users on delete cascade,
  woke_on     date not null,
  bed_at      time not null,
  wake_at     time not null,
  primary key (user_id, woke_on)
);
create table activities (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  name        text not null,
  role        text not null default '',
  on_date     date,
  hours       numeric(6,1),
  points      numeric(5,1),
  is_done     boolean not null default false
);
create table journal_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users on delete cascade,
  on_date     date not null,
  learned     text not null default '',
  stuck       text not null default '',
  next_step   text not null default ''
);

-- Thể dục: thông số để xếp bài, số đo cơ thể, nhật ký tập. Lịch tập do app tính lại từ các bảng này nên không lưu sẵn buổi nào.
-- Đây là dữ liệu sức khỏe: agent AI không được đọc ba bảng đầu (xem mục 13).
create table fitness_profiles (
  user_id      uuid primary key references users on delete cascade,
  sex          text not null check (sex in ('m', 'f')),
  birth_year   smallint not null check (birth_year between 1900 and 2100),
  height_cm    numeric(4,1) not null check (height_cm between 120 and 220),
  goal         text not null check (goal in ('fat', 'muscle', 'fit')),
  level        smallint not null default 1 check (level between 1 and 3),
  gear         text[] not null default '{}' check (gear <@ array['chair', 'step', 'band', 'db', 'bar', 'gym']),
  dumbbell_max numeric(4,1) check (dumbbell_max > 0),
  cardio       text[] not null default '{walk}' check (cardinality(cardio) > 0 and cardio <@ array['walk', 'jog', 'bike', 'rope', 'home']),
  days         smallint[] not null check (cardinality(days) between 1 and 6 and days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]), -- luôn chừa một ngày nghỉ
  start_at     time not null,
  day_starts   jsonb not null default '{}',                -- giờ riêng của từng thứ
  minutes      smallint not null check (minutes between 20 and 120),
  sore_joints  text[] not null default '{}',
  risks        text[] not null default '{}',               -- điều đã tích ở phần sàng lọc
  is_cleared   boolean not null default false,             -- bác sĩ đã đồng ý cho tập
  tests        jsonb not null default '{}',                -- số lần chống đẩy, giây plank... lúc đầu
  tested_on    date,
  swaps        jsonb not null default '{}',                -- bài tự đổi cho từng kiểu động tác
  banned       text[] not null default '{}',
  starts_on    date not null,
  is_paused    boolean not null default false,
  updated_at   timestamptz not null default now()
);
create table body_metrics (
  user_id      uuid not null references users on delete cascade,
  measured_on  date not null,
  weight_kg    numeric(5,2) check (weight_kg between 30 and 250),
  waist_cm     numeric(4,1) check (waist_cm between 40 and 200),
  primary key (user_id, measured_on),
  check (weight_kg is not null or waist_cm is not null)
);
create table workout_changes (                              -- buổi được dời hoặc cho nghỉ, theo ngày gốc trong lịch tuần
  user_id      uuid not null references users on delete cascade,
  planned_for  date not null,
  moved_to     date,
  moved_at     time,
  primary key (user_id, planned_for),
  check ((moved_to is null) = (moved_at is null))           -- cả hai null là nghỉ buổi đó
);
create table workouts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users on delete cascade,
  planned_for  date,                                        -- null: buổi vận động ngoài lịch
  on_date      date not null,
  name         text not null check (length(trim(name)) > 0),
  kind         text not null check (kind in ('full', 'upper', 'lower', 'cardio', 'light', 'own')),
  minutes      smallint not null check (minutes between 1 and 600),
  effort       smallint not null check (effort between 1 and 4), -- dễ, vừa, nặng, quá sức
  cardio_min   smallint not null default 0 check (cardio_min >= 0), -- phút quy về mức vừa, mức mạnh tính gấp đôi
  note         text not null default '',
  created_at   timestamptz not null default now(),
  unique (user_id, id),
  unique (user_id, planned_for)
);
create index on workouts (user_id, on_date);
create table workout_sets (
  user_id      uuid not null references users on delete cascade,
  workout_id   uuid not null,
  exercise     text not null,                               -- mã bài trong kho bài của app
  set_no       smallint not null check (set_no between 1 and 10),
  slot         text not null,
  goal         smallint not null check (goal > 0),
  done         smallint not null check (done >= 0),         -- số lần, hoặc số giây với bài giữ
  weight_kg    numeric(5,2) check (weight_kg > 0),
  primary key (user_id, workout_id, exercise, set_no),
  foreign key (user_id, workout_id) references workouts (user_id, id) on delete cascade
);

-- ============ 10. Cập nhật thời gian sửa ============
create trigger t_fitness   before update on fitness_profiles for each row execute function touch_updated_at();
create trigger t_profiles  before update on profiles  for each row execute function touch_updated_at();
create trigger t_documents before update on documents for each row execute function touch_updated_at();
create trigger t_curricula before update on curricula for each row execute function touch_updated_at();
create trigger t_notes     before update on notes     for each row execute function touch_updated_at();

-- ============ 11. Tổng kết môn và GPA (luôn báo số môn thiếu điểm) ============
create view course_results with (security_invoker = true) as
select c.user_id, c.id as course_id, c.semester_id, c.credits, c.count_in_gpa,
       coalesce(sum(g.weight), 0)                                         as weight_total,
       coalesce(sum(g.weight) filter (where g.score is not null), 0)      as weight_done,
       coalesce(c.final_score,
         case when sum(g.weight) = 100 and count(*) filter (where g.score is null) = 0
              then sum(g.score * g.weight) / 100 end)                     as raw_total,    -- null: chưa đủ điểm
       c.final_letter                                                     -- có điểm chữ thì quy đổi theo grading_schemes.bands
from courses c left join grades g on g.user_id = c.user_id and g.course_id = c.id
where c.status <> 'withdrawn'
group by c.id;

-- ============ 12. Chỉ mục cho mọi khóa ngoại còn thiếu ============
-- Không có chỉ mục thì mỗi lần xóa một môn hay một tài khoản phải quét cả bảng con.
-- Khóa kép (user_id, x) làm trước, vì chỉ mục đó dùng luôn được cho khóa user_id.
do $$ declare r record; n int; begin
  foreach n in array array[2, 1] loop
    for r in
      select c.conrelid::regclass as tbl, string_agg(format('%I', a.attname), ', ' order by k.ord) as cols
      from pg_constraint c
      cross join lateral unnest(c.conkey) with ordinality k(attnum, ord)
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
      where c.contype = 'f' and c.connamespace = 'public'::regnamespace and cardinality(c.conkey) = n
        and not exists (
          select 1 from pg_index i where i.indrelid = c.conrelid and i.indpred is null
            and (i.indkey[0] = c.conkey[n] or (i.indkey[0] = c.conkey[1] and i.indkey[1] = c.conkey[2])))
      group by c.oid, c.conrelid
    loop
      execute format('create index on %s (%s)', r.tbl, r.cols);
    end loop;
  end loop;
end $$;

-- ============ 13. Vai trò và Row Level Security ============
do $$ begin
  if not exists (select from pg_roles where rolname = 'slos_app')   then create role slos_app   nologin; end if;
  if not exists (select from pg_roles where rolname = 'slos_agent') then create role slos_agent nologin; end if;
end $$;
grant usage on schema public to slos_app, slos_agent;
grant select, insert, update, delete on all tables in schema public to slos_app;
grant usage on all sequences in schema public to slos_app, slos_agent;
revoke update, delete on ai_decisions from slos_app;                      -- nhật ký chỉ được thêm
grant select on all tables in schema public to slos_agent;
revoke select on users, push_subscriptions, connected_accounts from slos_agent;  -- agent không thấy email, mật khẩu, khóa đẩy, khóa Google
revoke select on fitness_profiles, body_metrics, workout_changes from slos_agent; -- không thấy số đo cơ thể, bệnh đã khai
revoke select on transactions, budgets, sleep_logs, journal_entries from slos_agent; -- không thấy thu chi, giấc ngủ, nhật ký
grant insert on ai_proposals, ai_decisions, ai_memory, chat_messages to slos_agent;

do $$ declare t text; begin
  for t in select c.table_name from information_schema.columns c join information_schema.tables b using (table_schema, table_name)
           where c.table_schema = 'public' and c.column_name = 'user_id' and b.table_type = 'BASE TABLE' loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy own_rows on %I using (user_id = app_user_id()) with check (user_id = app_user_id())', t);
  end loop;
end $$;
create policy no_private on chat_messages as restrictive for select to slos_agent using (not is_private); -- lượt có số liệu riêng
alter table users enable row level security;               -- không force: hai hàm đăng nhập bên dưới chạy bằng quyền chủ bảng
create policy own_account on users using (id = app_user_id()) with check (id = app_user_id());

-- Lúc đăng nhập chưa biết user_id nên không đọc được users qua RLS. Chỉ hai hàm này được tra theo email hoặc Google,
-- trả về vừa đủ để kiểm mật khẩu. Đăng ký thì API tự sinh uuid, đặt app.user_id rồi mới insert.
create function auth_by_email(p_email text) returns table (id uuid, password_hash text, email_verified boolean)
  language sql stable security definer set search_path = public
  as $$ select u.id, u.password_hash, u.email_verified from users u where lower(u.email) = lower(p_email) and u.deleted_at is null $$;
create function auth_by_google(p_sub text) returns uuid
  language sql stable security definer set search_path = public
  as $$ select u.id from users u where u.google_sub = p_sub and u.deleted_at is null $$;
revoke all on function auth_by_email(text), auth_by_google(text) from public;
grant execute on function auth_by_email(text), auth_by_google(text) to slos_app;

-- Gửi thông báo, sao lưu và xóa hẳn tài khoản sau 30 ngày là việc của tác vụ nền, chạy bằng một vai trò riêng
-- có thuộc tính BYPASSRLS. Không dùng slos_app cho các việc này.
