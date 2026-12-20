-- ============================================================================
-- BTECH CORNER — Migration 0017: Indian Universities & Manual College Entry
-- Target: Supabase PostgreSQL 15+ (incremental on top of 0014..0016)
--
-- Preserves all existing colleges, college IDs, profiles, branches, and RLS.
--   1. Creates public.universities (searchable directory across all 28 states
--      and 8 Union Territories) with normalized deduplication.
--   2. Seeds 95+ recognized Indian universities idempotently.
--   3. Creates ONE inactive sentinel college ('UNVERIFIED-MANUAL') with 8
--      standard branches so unmatched manual entries preserve NOT NULL FKs
--      without polluting public.colleges or granting access to real colleges.
--   4. Adds university_id, college_name_raw, college_name_normalized, and
--      college_verification_status to public.profiles and backfills existing
--      registered profiles safely.
--   5. Protects college_verification_status inside
--      protect_profile_privileged_columns() (no pg_trigger_depth() bypass).
-- ============================================================================

-- 1. public.universities
create table if not exists public.universities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 3 and 220),
  short_name text not null default '',
  normalized_name text not null,
  state_name text not null check (char_length(trim(state_name)) >= 2),
  city_name text not null default '',
  category text not null check (
    category in (
      'State University',
      'Central University',
      'Technical University',
      'Deemed-to-be University',
      'Institute of National Importance',
      'Private University',
      'Affiliating University',
      'Other Recognized University'
    )
  ),
  official_website text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_universities_norm_state
  on public.universities (normalized_name, lower(state_name));

create index if not exists idx_universities_state_active
  on public.universities (state_name, is_active, name);

create or replace function public.sync_university_normalized_name()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.normalized_name := pg_catalog.regexp_replace(
    pg_catalog.lower(pg_catalog.btrim(new.name)),
    '[^a-z0-9]+',
    ' ',
    'g'
  );
  return new;
end;
$$;

revoke all on function public.sync_university_normalized_name() from public, anon, authenticated;
grant execute on function public.sync_university_normalized_name() to service_role;

drop trigger if exists trg_universities_normalize on public.universities;
create trigger trg_universities_normalize
before insert or update on public.universities
for each row execute function public.sync_university_normalized_name();

drop trigger if exists trg_universities_updated_at on public.universities;
create trigger trg_universities_updated_at
before update on public.universities
for each row execute function public.handle_updated_at();

alter table public.universities enable row level security;
revoke all on public.universities from public, anon, authenticated;
grant select on public.universities to anon, authenticated;
grant select, insert, update, delete on public.universities to service_role;

drop policy if exists "Active universities readable by anon" on public.universities;
drop policy if exists "Active universities readable by authenticated" on public.universities;
drop policy if exists "Super admin manages universities" on public.universities;

create policy "Active universities readable by anon" on public.universities
for select to anon using (is_active = true);

create policy "Active universities readable by authenticated" on public.universities
for select to authenticated using (is_active = true or public.is_super_admin_role());

create policy "Super admin manages universities" on public.universities
for all to authenticated
using (public.is_super_admin_role())
with check (public.is_super_admin_role());

-- 2. Seed recognized Indian universities across all 28 states & 8 UTs
with univ_seed(name, short_name, state_name, city_name, category, official_website) as (
  values
    -- Madhya Pradesh
    ('Rajiv Gandhi Proudyogiki Vishwavidyalaya', 'RGPV', 'Madhya Pradesh', 'Bhopal', 'Technical University', 'https://www.rgpv.ac.in'),
    ('Devi Ahilya Vishwavidyalaya', 'DAVV', 'Madhya Pradesh', 'Indore', 'State University', 'https://www.dauniv.ac.in'),
    ('Barkatullah University', 'BU Bhopal', 'Madhya Pradesh', 'Bhopal', 'State University', 'https://www.bubhopal.ac.in'),
    ('Jiwaji University', 'JU Gwalior', 'Madhya Pradesh', 'Gwalior', 'State University', 'https://jiwaji.edu'),
    ('Vikram University', 'VU Ujjain', 'Madhya Pradesh', 'Ujjain', 'State University', 'https://vikramuniv.ac.in'),
    ('Dr. Harisingh Gour Vishwavidyalaya', 'DHSGV Sagar', 'Madhya Pradesh', 'Sagar', 'Central University', 'https://www.dhsgsu.edu.in'),
    ('Indira Gandhi National Tribal University', 'IGNTU', 'Madhya Pradesh', 'Amarkantak', 'Central University', 'https://www.igntu.ac.in'),
    ('Rani Durgavati Vishwavidyalaya', 'RDVV Jabalpur', 'Madhya Pradesh', 'Jabalpur', 'State University', 'https://www.rdunijbpin.org'),
    ('Indian Institute of Technology Indore', 'IIT Indore', 'Madhya Pradesh', 'Indore', 'Institute of National Importance', 'https://www.iiti.ac.in'),
    ('Maulana Azad National Institute of Technology Bhopal', 'MANIT Bhopal', 'Madhya Pradesh', 'Bhopal', 'Institute of National Importance', 'https://www.manit.ac.in'),
    ('Medi-Caps University', 'Medi-Caps', 'Madhya Pradesh', 'Indore', 'Private University', 'https://www.medicaps.ac.in'),
    ('Sage University Indore', 'SAGE Indore', 'Madhya Pradesh', 'Indore', 'Private University', 'https://sageuniversity.in'),
    -- Maharashtra
    ('Savitribai Phule Pune University', 'SPPU', 'Maharashtra', 'Pune', 'State University', 'https://www.unipune.ac.in'),
    ('University of Mumbai', 'MU', 'Maharashtra', 'Mumbai', 'State University', 'https://mu.ac.in'),
    ('Dr. Babasaheb Ambedkar Technological University', 'DBATU', 'Maharashtra', 'Lonere', 'Technical University', 'https://dbatu.ac.in'),
    ('Rashtrasant Tukadoji Maharaj Nagpur University', 'RTMNU', 'Maharashtra', 'Nagpur', 'State University', 'https://nagpuruniversity.ac.in'),
    ('Shivaji University', 'SUK Kolhapur', 'Maharashtra', 'Kolhapur', 'State University', 'https://www.unishivaji.ac.in'),
    ('Sant Gadge Baba Amravati University', 'SGBAU', 'Maharashtra', 'Amravati', 'State University', 'https://www.sgbau.ac.in'),
    ('Dr. Babasaheb Ambedkar Marathwada University', 'BAMU', 'Maharashtra', 'Chhatrapati Sambhajinagar', 'State University', 'https://www.bamu.ac.in'),
    ('Indian Institute of Technology Bombay', 'IIT Bombay', 'Maharashtra', 'Mumbai', 'Institute of National Importance', 'https://www.iitb.ac.in'),
    ('Visvesvaraya National Institute of Technology Nagpur', 'VNIT Nagpur', 'Maharashtra', 'Nagpur', 'Institute of National Importance', 'https://vnit.ac.in'),
    ('Symbiosis International (Deemed University)', 'SIU Pune', 'Maharashtra', 'Pune', 'Deemed-to-be University', 'https://www.siu.edu.in'),
    ('MIT World Peace University', 'MIT-WPU', 'Maharashtra', 'Pune', 'Private University', 'https://mitwpu.edu.in'),
    ('Narsee Monjee Institute of Management Studies', 'NMIMS', 'Maharashtra', 'Mumbai', 'Deemed-to-be University', 'https://www.nmims.edu'),
    -- Karnataka
    ('Visvesvaraya Technological University', 'VTU', 'Karnataka', 'Belagavi', 'Technical University', 'https://vtu.ac.in'),
    ('University of Mysore', 'UoM', 'Karnataka', 'Mysuru', 'State University', 'https://uni-mysore.ac.in'),
    ('Bangalore University', 'BU Bengaluru', 'Karnataka', 'Bengaluru', 'State University', 'https://bangaloreuniversity.karnataka.gov.in'),
    ('Mangalore University', 'MU Mangaluru', 'Karnataka', 'Mangaluru', 'State University', 'https://mangaloreuniversity.ac.in'),
    ('Indian Institute of Science Bengaluru', 'IISc', 'Karnataka', 'Bengaluru', 'Institute of National Importance', 'https://www.iisc.ac.in'),
    ('National Institute of Technology Karnataka Surathkal', 'NIT Surathkal', 'Karnataka', 'Surathkal', 'Institute of National Importance', 'https://www.nitk.ac.in'),
    ('Manipal Academy of Higher Education', 'MAHE Manipal', 'Karnataka', 'Manipal', 'Deemed-to-be University', 'https://manipal.edu'),
    ('PES University', 'PESU', 'Karnataka', 'Bengaluru', 'Private University', 'https://pes.edu'),
    ('Jain (Deemed-to-be University)', 'Jain University', 'Karnataka', 'Bengaluru', 'Deemed-to-be University', 'https://www.jainuniversity.ac.in'),
    ('Christ (Deemed to be University)', 'Christ University', 'Karnataka', 'Bengaluru', 'Deemed-to-be University', 'https://christuniversity.in'),
    -- Uttar Pradesh
    ('Dr. A.P.J. Abdul Kalam Technical University', 'AKTU', 'Uttar Pradesh', 'Lucknow', 'Technical University', 'https://aktu.ac.in'),
    ('Banaras Hindu University', 'BHU', 'Uttar Pradesh', 'Varanasi', 'Central University', 'https://www.bhu.ac.in'),
    ('Aligarh Muslim University', 'AMU', 'Uttar Pradesh', 'Aligarh', 'Central University', 'https://www.amu.ac.in'),
    ('University of Allahabad', 'UoA', 'Uttar Pradesh', 'Prayagraj', 'Central University', 'https://www.allduniv.ac.in'),
    ('University of Lucknow', 'LU', 'Uttar Pradesh', 'Lucknow', 'State University', 'https://www.lkouniv.ac.in'),
    ('Madan Mohan Malaviya University of Technology', 'MMMUT', 'Uttar Pradesh', 'Gorakhpur', 'Technical University', 'https://www.mmmut.ac.in'),
    ('Harcourt Butler Technical University', 'HBTU', 'Uttar Pradesh', 'Kanpur', 'Technical University', 'https://hbtu.ac.in'),
    ('Indian Institute of Technology Kanpur', 'IIT Kanpur', 'Uttar Pradesh', 'Kanpur', 'Institute of National Importance', 'https://www.iitk.ac.in'),
    ('Indian Institute of Technology (BHU) Varanasi', 'IIT BHU', 'Uttar Pradesh', 'Varanasi', 'Institute of National Importance', 'https://www.iitbhu.ac.in'),
    ('Motilal Nehru National Institute of Technology Allahabad', 'MNNIT', 'Uttar Pradesh', 'Prayagraj', 'Institute of National Importance', 'https://www.mnnit.ac.in'),
    ('Amity University Uttar Pradesh', 'Amity Noida', 'Uttar Pradesh', 'Noida', 'Private University', 'https://www.amity.edu'),
    ('Bennett University', 'Bennett', 'Uttar Pradesh', 'Greater Noida', 'Private University', 'https://www.bennett.edu.in'),
    ('Sharda University', 'Sharda', 'Uttar Pradesh', 'Greater Noida', 'Private University', 'https://www.sharda.ac.in'),
    ('Jaypee Institute of Information Technology', 'JIIT Noida', 'Uttar Pradesh', 'Noida', 'Deemed-to-be University', 'https://www.jiit.ac.in'),
    -- Tamil Nadu
    ('Anna University', 'AU Chennai', 'Tamil Nadu', 'Chennai', 'Technical University', 'https://www.annauniv.edu'),
    ('University of Madras', 'UNOM', 'Tamil Nadu', 'Chennai', 'State University', 'https://www.unom.ac.in'),
    ('Bharathiar University', 'BU Coimbatore', 'Tamil Nadu', 'Coimbatore', 'State University', 'https://b-u.ac.in'),
    ('Indian Institute of Technology Madras', 'IIT Madras', 'Tamil Nadu', 'Chennai', 'Institute of National Importance', 'https://www.iitm.ac.in'),
    ('National Institute of Technology Tiruchirappalli', 'NIT Trichy', 'Tamil Nadu', 'Tiruchirappalli', 'Institute of National Importance', 'https://www.nitt.edu'),
    ('Vellore Institute of Technology', 'VIT Vellore', 'Tamil Nadu', 'Vellore', 'Deemed-to-be University', 'https://vit.ac.in'),
    ('SRM Institute of Science and Technology', 'SRMIST', 'Tamil Nadu', 'Chennai', 'Deemed-to-be University', 'https://www.srmist.edu.in'),
    ('Amrita Vishwa Vidyapeetham', 'Amrita', 'Tamil Nadu', 'Coimbatore', 'Deemed-to-be University', 'https://www.amrita.edu'),
    ('SASTRA Deemed University', 'SASTRA', 'Tamil Nadu', 'Thanjavur', 'Deemed-to-be University', 'https://www.sastra.edu'),
    -- Delhi
    ('University of Delhi', 'DU', 'Delhi', 'New Delhi', 'Central University', 'https://www.du.ac.in'),
    ('Guru Gobind Singh Indraprastha University', 'GGSIPU', 'Delhi', 'New Delhi', 'State University', 'https://www.ipu.ac.in'),
    ('Jawaharlal Nehru University', 'JNU', 'Delhi', 'New Delhi', 'Central University', 'https://www.jnu.ac.in'),
    ('Jamia Millia Islamia', 'JMI', 'Delhi', 'New Delhi', 'Central University', 'https://www.jmi.ac.in'),
    ('Delhi Technological University', 'DTU', 'Delhi', 'New Delhi', 'State University', 'https://www.dtu.ac.in'),
    ('Netaji Subhas University of Technology', 'NSUT', 'Delhi', 'New Delhi', 'State University', 'https://www.nsut.ac.in'),
    ('Indraprastha Institute of Information Technology Delhi', 'IIIT Delhi', 'Delhi', 'New Delhi', 'State University', 'https://www.iiitd.ac.in'),
    ('Indian Institute of Technology Delhi', 'IIT Delhi', 'Delhi', 'New Delhi', 'Institute of National Importance', 'https://home.iitd.ac.in'),
    -- Telangana
    ('Jawaharlal Nehru Technological University Hyderabad', 'JNTU Hyderabad', 'Telangana', 'Hyderabad', 'Technical University', 'https://jntuh.ac.in'),
    ('Osmania University', 'OU Hyderabad', 'Telangana', 'Hyderabad', 'State University', 'https://www.osmania.ac.in'),
    ('University of Hyderabad', 'UoH', 'Telangana', 'Hyderabad', 'Central University', 'https://uohyd.ac.in'),
    ('International Institute of Information Technology Hyderabad', 'IIIT Hyderabad', 'Telangana', 'Hyderabad', 'Deemed-to-be University', 'https://www.iiit.ac.in'),
    ('Indian Institute of Technology Hyderabad', 'IIT Hyderabad', 'Telangana', 'Hyderabad', 'Institute of National Importance', 'https://www.iith.ac.in'),
    ('National Institute of Technology Warangal', 'NIT Warangal', 'Telangana', 'Warangal', 'Institute of National Importance', 'https://www.nitw.ac.in'),
    -- Andhra Pradesh
    ('Jawaharlal Nehru Technological University Kakinada', 'JNTUK', 'Andhra Pradesh', 'Kakinada', 'Technical University', 'https://www.jntuk.edu.in'),
    ('Jawaharlal Nehru Technological University Anantapur', 'JNTUA', 'Andhra Pradesh', 'Anantapur', 'Technical University', 'https://www.jntua.ac.in'),
    ('Andhra University', 'AU Visakhapatnam', 'Andhra Pradesh', 'Visakhapatnam', 'State University', 'https://www.andhrauniversity.edu.in'),
    ('KL (Deemed to be University)', 'KLU', 'Andhra Pradesh', 'Vijayawada', 'Deemed-to-be University', 'https://www.kluniversity.in'),
    ('Indian Institute of Technology Tirupati', 'IIT Tirupati', 'Andhra Pradesh', 'Tirupati', 'Institute of National Importance', 'https://www.iittp.ac.in'),
    -- West Bengal
    ('Maulana Abul Kalam Azad University of Technology', 'MAKAUT', 'West Bengal', 'Kolkata', 'Technical University', 'https://makautwb.ac.in'),
    ('Jadavpur University', 'JU Kolkata', 'West Bengal', 'Kolkata', 'State University', 'https://jadavpuruniversity.in'),
    ('University of Calcutta', 'CU Kolkata', 'West Bengal', 'Kolkata', 'State University', 'https://www.caluniv.ac.in'),
    ('Indian Institute of Technology Kharagpur', 'IIT Kharagpur', 'West Bengal', 'Kharagpur', 'Institute of National Importance', 'https://www.iitkgp.ac.in'),
    ('National Institute of Technology Durgapur', 'NIT Durgapur', 'West Bengal', 'Durgapur', 'Institute of National Importance', 'https://nitdgp.ac.in'),
    ('Visva-Bharati University', 'Visva-Bharati', 'West Bengal', 'Santiniketan', 'Central University', 'https://www.visvabharati.ac.in'),
    -- Gujarat
    ('Gujarat Technological University', 'GTU', 'Gujarat', 'Ahmedabad', 'Technical University', 'https://www.gtu.ac.in'),
    ('Maharaja Sayajirao University of Baroda', 'MSU Baroda', 'Gujarat', 'Vadodara', 'State University', 'https://www.msubaroda.ac.in'),
    ('Nirma University', 'Nirma', 'Gujarat', 'Ahmedabad', 'Private University', 'https://nirmauni.ac.in'),
    ('Sardar Vallabhbhai National Institute of Technology Surat', 'SVNIT Surat', 'Gujarat', 'Surat', 'Institute of National Importance', 'https://www.svnit.ac.in'),
    ('Indian Institute of Technology Gandhinagar', 'IIT Gandhinagar', 'Gujarat', 'Gandhinagar', 'Institute of National Importance', 'https://iitgn.ac.in'),
    -- Rajasthan
    ('Rajasthan Technical University', 'RTU Kota', 'Rajasthan', 'Kota', 'Technical University', 'https://www.rtu.ac.in'),
    ('Bikaner Technical University', 'BTU', 'Rajasthan', 'Bikaner', 'Technical University', 'https://btu.ac.in'),
    ('Birla Institute of Technology and Science Pilani', 'BITS Pilani', 'Rajasthan', 'Pilani', 'Deemed-to-be University', 'https://www.bits-pilani.ac.in'),
    ('Malaviya National Institute of Technology Jaipur', 'MNIT Jaipur', 'Rajasthan', 'Jaipur', 'Institute of National Importance', 'https://www.mnit.ac.in'),
    ('Indian Institute of Technology Jodhpur', 'IIT Jodhpur', 'Rajasthan', 'Jodhpur', 'Institute of National Importance', 'https://www.iitj.ac.in'),
    -- Punjab & Chandigarh
    ('I.K. Gujral Punjab Technical University', 'IKGPTU', 'Punjab', 'Jalandhar', 'Technical University', 'https://ptu.ac.in'),
    ('Lovely Professional University', 'LPU', 'Punjab', 'Phagwara', 'Private University', 'https://www.lpu.in'),
    ('Thapar Institute of Engineering and Technology', 'TIET Patiala', 'Punjab', 'Patiala', 'Deemed-to-be University', 'https://www.thapar.edu'),
    ('Chandigarh University', 'CU Mohali', 'Punjab', 'Mohali', 'Private University', 'https://www.cuchd.in'),
    ('Panjab University', 'PU Chandigarh', 'Chandigarh', 'Chandigarh', 'State University', 'https://puchd.ac.in'),
    ('Punjab Engineering College', 'PEC Chandigarh', 'Chandigarh', 'Chandigarh', 'Deemed-to-be University', 'https://pec.ac.in'),
    -- Haryana
    ('J.C. Bose University of Science and Technology, YMCA', 'YMCA Faridabad', 'Haryana', 'Faridabad', 'State University', 'https://jcboseust.ac.in'),
    ('Deenbandhu Chhotu Ram University of Science and Technology', 'DCRUST', 'Haryana', 'Sonipat', 'State University', 'https://www.dcrustm.ac.in'),
    ('National Institute of Technology Kurukshetra', 'NIT Kurukshetra', 'Haryana', 'Kurukshetra', 'Institute of National Importance', 'https://nitkkr.ac.in'),
    -- Uttarakhand & Himachal Pradesh
    ('Veer Madho Singh Bhandari Uttarakhand Technical University', 'UTU Dehradun', 'Uttarakhand', 'Dehradun', 'Technical University', 'https://uktech.ac.in'),
    ('Indian Institute of Technology Roorkee', 'IIT Roorkee', 'Uttarakhand', 'Roorkee', 'Institute of National Importance', 'https://www.iitr.ac.in'),
    ('Graphic Era (Deemed to be University)', 'GEU Dehradun', 'Uttarakhand', 'Dehradun', 'Deemed-to-be University', 'https://geu.ac.in'),
    ('Himachal Pradesh Technical University', 'HPTU Hamirpur', 'Himachal Pradesh', 'Hamirpur', 'Technical University', 'https://www.himtu.ac.in'),
    ('National Institute of Technology Hamirpur', 'NIT Hamirpur', 'Himachal Pradesh', 'Hamirpur', 'Institute of National Importance', 'https://nith.ac.in'),
    -- Kerala
    ('APJ Abdul Kalam Technological University', 'KTU Kerala', 'Kerala', 'Thiruvananthapuram', 'Technical University', 'https://ktu.edu.in'),
    ('Cochin University of Science and Technology', 'CUSAT', 'Kerala', 'Kochi', 'State University', 'https://www.cusat.ac.in'),
    ('National Institute of Technology Calicut', 'NIT Calicut', 'Kerala', 'Kozhikode', 'Institute of National Importance', 'https://nitc.ac.in'),
    -- Odisha, Bihar, Jharkhand, Chhattisgarh
    ('Biju Patnaik University of Technology', 'BPUT Rourkela', 'Odisha', 'Rourkela', 'Technical University', 'https://www.bput.ac.in'),
    ('Kalinga Institute of Industrial Technology', 'KIIT Bhubaneswar', 'Odisha', 'Bhubaneswar', 'Deemed-to-be University', 'https://kiit.ac.in'),
    ('National Institute of Technology Rourkela', 'NIT Rourkela', 'Odisha', 'Rourkela', 'Institute of National Importance', 'https://www.nitrkl.ac.in'),
    ('Bihar Engineering University', 'BEU Patna', 'Bihar', 'Patna', 'Technical University', 'https://beu-bih.ac.in'),
    ('National Institute of Technology Patna', 'NIT Patna', 'Bihar', 'Patna', 'Institute of National Importance', 'https://www.nitp.ac.in'),
    ('Jharkhand University of Technology', 'JUT Ranchi', 'Jharkhand', 'Ranchi', 'Technical University', 'https://jutranchi.ac.in'),
    ('Birla Institute of Technology Mesra', 'BIT Mesra', 'Jharkhand', 'Ranchi', 'Deemed-to-be University', 'https://www.bitmesra.ac.in'),
    ('Chhattisgarh Swami Vivekanand Technical University', 'CSVTU Bhilai', 'Chhattisgarh', 'Bhilai', 'Technical University', 'https://csvtu.ac.in'),
    ('National Institute of Technology Raipur', 'NIT Raipur', 'Chhattisgarh', 'Raipur', 'Institute of National Importance', 'https://www.nitrr.ac.in'),
    -- Goa & Remaining States / UTs
    ('Goa University', 'GU', 'Goa', 'Panaji', 'State University', 'https://www.unigoa.ac.in'),
    ('Assam Science and Technology University', 'ASTU Guwahati', 'Assam', 'Guwahati', 'Technical University', 'https://astu.ac.in'),
    ('Indian Institute of Technology Guwahati', 'IIT Guwahati', 'Assam', 'Guwahati', 'Institute of National Importance', 'https://www.iitg.ac.in'),
    ('Tezpur University', 'TU', 'Assam', 'Tezpur', 'Central University', 'https://www.tezu.ernet.in'),
    ('North-Eastern Hill University', 'NEHU', 'Meghalaya', 'Shillong', 'Central University', 'https://www.nehu.ac.in'),
    ('Manipur University', 'MU Imphal', 'Manipur', 'Imphal', 'Central University', 'https://www.manipuruniv.ac.in'),
    ('Mizoram University', 'MZU', 'Mizoram', 'Aizawl', 'Central University', 'https://mzu.edu.in'),
    ('Nagaland University', 'NU', 'Nagaland', 'Lumami', 'Central University', 'https://nagalanduniversity.ac.in'),
    ('Tripura University', 'Tripura Univ', 'Tripura', 'Agartala', 'Central University', 'https://tripurauniv.ac.in'),
    ('Rajiv Gandhi University', 'RGU Arunachal', 'Arunachal Pradesh', 'Itanagar', 'Central University', 'https://rgu.ac.in'),
    ('Sikkim University', 'CUS Sikkim', 'Sikkim', 'Gangtok', 'Central University', 'https://cus.ac.in'),
    ('University of Kashmir', 'UoK', 'Jammu and Kashmir', 'Srinagar', 'State University', 'https://www.kashmiruniversity.net'),
    ('University of Jammu', 'UoJ', 'Jammu and Kashmir', 'Jammu', 'State University', 'https://www.jammuuniversity.ac.in'),
    ('Central University of Kashmir', 'CUK', 'Jammu and Kashmir', 'Ganderbal', 'Central University', 'https://www.cukashmir.ac.in'),
    ('University of Ladakh', 'UoL', 'Ladakh', 'Leh', 'State University', 'https://uol.ac.in'),
    ('Pondicherry University', 'PU Puducherry', 'Puducherry', 'Puducherry', 'Central University', 'https://www.pondiuni.edu.in'),
    ('Andaman and Nicobar Islands / Pondicherry Affiliated Institutes', 'AN Islands (PU)', 'Andaman and Nicobar Islands', 'Sri Vijaya Puram', 'Affiliating University', null),
    ('Dadra and Nagar Haveli & Daman and Diu / Gujarat Affiliated', 'DNHDD Affiliated', 'Dadra and Nagar Haveli and Daman and Diu', 'Silvassa', 'Affiliating University', null),
    ('University of Calicut (Lakshadweep Off-Campus)', 'Calicut (LD)', 'Lakshadweep', 'Kavaratti', 'Affiliating University', null)
)
insert into public.universities (name, short_name, normalized_name, state_name, city_name, category, official_website)
select
  v.name,
  v.short_name,
  pg_catalog.regexp_replace(pg_catalog.lower(pg_catalog.btrim(v.name)), '[^a-z0-9]+', ' ', 'g'),
  v.state_name,
  v.city_name,
  v.category,
  v.official_website
from univ_seed v
where not exists (
  select 1 from public.universities u
  where u.normalized_name = pg_catalog.regexp_replace(pg_catalog.lower(pg_catalog.btrim(v.name)), '[^a-z0-9]+', ' ', 'g')
    and lower(u.state_name) = lower(v.state_name)
);

-- 3. Single inactive sentinel college for unmatched manual entries
--    Prevents duplicate college creation & blocks unauthorized access to real colleges.
insert into public.colleges (code, name, short_name, city, state, country, college_type, approval_status, description, is_active)
select
  'UNVERIFIED-MANUAL',
  'Unverified College (Manual Entry)',
  'Unverified College',
  'India',
  'All India',
  'India',
  'Other',
  'pending',
  'Internal placeholder holding unmatched manually entered college names until verified by administrators.',
  false
where not exists (
  select 1 from public.colleges where code = 'UNVERIFIED-MANUAL'
);

with default_branches(code, name, short_name, display_order) as (
  values
    ('CSE', 'Computer Science & Engineering', 'CSE', 1),
    ('CSE-AIML', 'CSE (AI & Machine Learning)', 'CSE AI & ML', 2),
    ('CSE-CYB', 'CSE (Cybersecurity)', 'CSE Cyber', 3),
    ('IT', 'Information Technology', 'IT', 4),
    ('ECE', 'Electronics & Communication', 'ECE', 5),
    ('EE', 'Electrical Engineering', 'EE', 6),
    ('ME', 'Mechanical Engineering', 'ME', 7),
    ('CE', 'Civil Engineering', 'CE', 8)
)
insert into public.branches (college_id, code, name, short_name, total_semesters, is_active, display_order)
select c.id, db.code, db.name, db.short_name, 8, true, db.display_order
from public.colleges c
cross join default_branches db
where c.code = 'UNVERIFIED-MANUAL'
  and not exists (
    select 1 from public.branches b
    where b.college_id = c.id and upper(b.code) = upper(db.code)
  );

-- 4. Add university_id, raw/normalized college name, and verification status to public.profiles
alter table public.profiles
  add column if not exists university_id uuid references public.universities(id) on delete set null,
  add column if not exists college_name_raw text,
  add column if not exists college_name_normalized text,
  add column if not exists college_verification_status text not null default 'unverified';

do $$
begin
  if not exists (
    select 1 from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public' and rel.relname = 'profiles'
      and con.conname = 'chk_profiles_college_verif_status'
  ) then
    alter table public.profiles
      add constraint chk_profiles_college_verif_status
      check (college_verification_status in ('unverified', 'matched', 'verified'));
  end if;
end
$$;

create index if not exists idx_profiles_university on public.profiles (university_id);
create index if not exists idx_profiles_college_norm on public.profiles (college_name_normalized);

-- Backfill existing profiles safely so existing registered users keep their verified college
update public.profiles p
set
  college_name_raw = coalesce(p.college_name_raw, c.name),
  college_name_normalized = coalesce(
    p.college_name_normalized,
    pg_catalog.regexp_replace(pg_catalog.lower(pg_catalog.btrim(c.name)), '[^a-z0-9]+', ' ', 'g')
  ),
  college_verification_status = case
    when c.code = 'UNVERIFIED-MANUAL' then 'unverified'
    else 'verified'
  end
from public.colleges c
where p.college_id = c.id
  and (p.college_name_raw is null or p.college_name_normalized is null);

-- 5. Protect college_verification_status inside protect_profile_privileged_columns()
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  jwt_role text := coalesce(pg_catalog.current_setting('request.jwt.claim.role', true), '');
  claims_role text := '';
  actor_role text;
begin
  begin
    claims_role := coalesce(
      (nullif(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
      ''
    );
  exception when others then
    claims_role := '';
  end;

  if current_user in ('service_role', 'postgres', 'supabase_admin')
     or jwt_role = 'service_role'
     or claims_role = 'service_role' then
    return new;
  end if;

  if new.id is distinct from old.id
     or new.created_at is distinct from old.created_at then
    raise exception 'Immutable profile identifier or timestamp cannot be altered.';
  end if;

  if new.email_verified is distinct from old.email_verified then
    raise exception 'Email verification status can only be set by trusted auth verification.';
  end if;

  if new.is_verified is distinct from old.is_verified
     or new.verified_method is distinct from old.verified_method
     or new.verified_at is distinct from old.verified_at
     or new.college_verification_status is distinct from old.college_verification_status then
    raise exception 'Verification status can only be set through approved server review.';
  end if;

  new.followers_count := old.followers_count;
  new.following_count := old.following_count;

  actor_role := public.current_user_role();

  if coalesce(actor_role, 'student') not in ('admin', 'super_admin') then
    if new.role is distinct from old.role then
      raise exception 'Role modification is restricted to Super Admin.';
    end if;
    if new.is_suspended is distinct from old.is_suspended
       or new.suspension_reason is distinct from old.suspension_reason
       or new.suspended_until is distinct from old.suspended_until
       or new.suspended_at is distinct from old.suspended_at
       or new.suspended_by is distinct from old.suspended_by then
      raise exception 'Suspension flags can only be changed by administrators.';
    end if;
    if new.admin_username is distinct from old.admin_username then
      raise exception 'Admin usernames are restricted to Super Admin.';
    end if;
    if new.college_id is distinct from old.college_id
       or new.branch_id is distinct from old.branch_id
       or new.semester_id is distinct from old.semester_id
       or new.academic_year is distinct from old.academic_year then
      raise exception 'Students cannot alter verified college, branch, semester, or academic year directly.';
    end if;
    return new;
  end if;

  if actor_role = 'admin' then
    if new.role is distinct from old.role then
      raise exception 'Only Super Admin may assign or modify administrator roles.';
    end if;
    if new.admin_username is distinct from old.admin_username then
      raise exception 'Only Super Admin may assign administrator login usernames.';
    end if;
    if old.role = 'super_admin' and (
      new.is_suspended is distinct from old.is_suspended
      or new.suspension_reason is distinct from old.suspension_reason
      or new.suspended_until is distinct from old.suspended_until
      or new.college_id is distinct from old.college_id
      or new.branch_id is distinct from old.branch_id
    ) then
      raise exception 'Ordinary administrators cannot modify Super Admin accounts.';
    end if;
    if old.role = 'admin' and auth.uid() is distinct from old.id and (
      new.is_suspended is distinct from old.is_suspended
      or new.suspension_reason is distinct from old.suspension_reason
      or new.suspended_until is distinct from old.suspended_until
    ) then
      raise exception 'Only Super Admin may suspend or restore another administrator.';
    end if;
  end if;

  if old.role = 'super_admin' and new.is_suspended = true then
    raise exception 'Super Admin account cannot be suspended directly.';
  end if;

  return new;
end;
$$;

revoke all on function public.protect_profile_privileged_columns() from public, anon, authenticated;
grant execute on function public.protect_profile_privileged_columns() to service_role;

notify pgrst, 'reload schema';
