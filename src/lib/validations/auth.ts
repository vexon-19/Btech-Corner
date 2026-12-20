import { z } from 'zod';
import {
  COLLEGE_TYPES,
  COURSE_DEGREE_TYPES,
  DEFAULT_DEGREE_NAME_BY_COURSE,
} from '@/data/india-directory';

const CONTACT_REGEX = /^[+]?[0-9\s-]{10,15}$/;
const ENROLLMENT_REGEX = /^[A-Za-z0-9/_-]{5,32}$/;
const STUDENT_USERNAME_REGEX = /^[a-z0-9][a-z0-9_-]{2,29}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const RESERVED_STUDENT_USERNAMES = new Set([
  'admin',
  'api',
  'auth',
  'login',
  'register',
  'dashboard',
  'profile',
  'community',
  'teams',
  'colleges',
  'events',
  'opportunities',
  'resources',
  'study-hub',
  'notifications',
  'moderator',
  'onboarding',
  'report-bug',
  'shree',
  'ai-assistant',
  'about',
  'contributors',
  'founder',
  'contact',
  'u',
  'null',
  'undefined',
  'system',
  'btechcorner',
  'support',
]);

export function normalizeContactNumber(value: string): string {
  return value.replace(/[\s-]/g, '').trim();
}

export function normalizeEnrollmentNumber(value: string): string {
  return value.trim().toUpperCase();
}

export function normalizeStudentUsername(value: string): string {
  return value.trim().replace(/^@+/, '').toLowerCase();
}

export function isValidStudentUsername(value: string): boolean {
  const normalized = normalizeStudentUsername(value);
  return STUDENT_USERNAME_REGEX.test(normalized) && !RESERVED_STUDENT_USERNAMES.has(normalized);
}

const optionalContactSchema = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine(
    (val) =>
      val.length === 0 ||
      (CONTACT_REGEX.test(val) && normalizeContactNumber(val).replace(/^\+/, '').length >= 10),
    {
      message: 'Enter a valid 10 to 15 digit contact number or leave empty.',
    },
  );

const optionalEnrollmentSchema = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((val) => val.length === 0 || ENROLLMENT_REGEX.test(val), {
    message: 'Enrollment/Roll number must be 5 to 32 letters/digits when provided.',
  });

const tagsArraySchema = z
  .array(z.string().trim().min(1).max(40))
  .max(15)
  .optional()
  .default([]);

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(100, 'Full name must be under 100 characters.'),
    username: z
      .string()
      .trim()
      .transform((val) => normalizeStudentUsername(val))
      .refine((val) => STUDENT_USERNAME_REGEX.test(val), {
        message: 'Username must be 3–30 chars (lowercase letters, numbers, _ or -).',
      })
      .refine((val) => !RESERVED_STUDENT_USERNAMES.has(val), {
        message: 'This username is reserved. Please pick another handle.',
      }),
    email: z
      .string()
      .trim()
      .email('Please enter a valid email address.')
      .transform((val) => val.toLowerCase()),
    contactNumber: optionalContactSchema,
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[a-z]/, 'Include at least one lowercase letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
    country: z.string().trim().min(2).max(60).optional().default('India'),
    stateName: z.string().trim().min(2, 'Select your State / Union Territory.').max(80),
    cityName: z.string().trim().min(2, 'Enter your City.').max(80),
    universityId: z
      .string()
      .trim()
      .optional()
      .nullable()
      .default('')
      .refine((v) => !v || UUID_REGEX.test(v), {
        message: 'Please select a valid university.',
      }),
    collegeName: z
      .string()
      .trim()
      .min(3, 'Please enter your college’s complete official name.')
      .max(180, 'College name must be under 180 characters.'),
    collegeId: z
      .string()
      .trim()
      .optional()
      .default('')
      .refine((v) => !v || UUID_REGEX.test(v), {
        message: 'Invalid college reference.',
      }),
    courseType: z.enum(COURSE_DEGREE_TYPES).optional().default('B.Tech'),
    degreeName: z.string().trim().max(100).optional().default(''),
    departmentName: z.string().trim().max(100).optional().default(''),
    enrollmentNumber: optionalEnrollmentSchema,
    branchId: z
      .string()
      .trim()
      .optional()
      .default('')
      .refine((v) => !v || UUID_REGEX.test(v), {
        message: 'Please select a valid engineering branch.',
      }),
    branchCode: z.string().trim().max(24).optional().default('CSE'),
    academicYear: z.coerce
      .number()
      .int()
      .min(1, 'Select academic year between 1 and 6.')
      .max(6, 'Select a valid academic year.'),
    graduationYear: z.coerce
      .number()
      .int()
      .min(2020, 'Select a valid graduation year.')
      .max(2036, 'Select a valid graduation year.')
      .optional()
      .default(new Date().getFullYear() + 3),
    currentSemester: z.coerce
      .number()
      .int()
      .min(1, 'Select current semester.')
      .max(12, 'Select a valid semester.'),
    skills: tagsArraySchema,
    interests: tagsArraySchema,
    bio: z.string().trim().max(280, 'Introduction must be under 280 characters.').optional().default(''),
    avatarDataUrl: z.string().max(2_200_000).optional().nullable(),
    showCollegePublicly: z.boolean().default(true),
    showBranchPublicly: z.boolean().default(true),
    showSemesterPublicly: z.boolean().default(false),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })
  .transform((data) => ({
    ...data,
    degreeName:
      data.degreeName.trim() || DEFAULT_DEGREE_NAME_BY_COURSE[data.courseType] || data.courseType,
  }));

export type RegisterFormInput = z.input<typeof registerSchema>;
export type RegisterFormValues = z.output<typeof registerSchema>;

export const onboardingSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(100, 'Full name must be under 100 characters.'),
    username: z
      .string()
      .trim()
      .transform((val) => normalizeStudentUsername(val))
      .refine((val) => STUDENT_USERNAME_REGEX.test(val), {
        message: 'Username must be 3–30 chars (lowercase letters, numbers, _ or -).',
      })
      .refine((val) => !RESERVED_STUDENT_USERNAMES.has(val), {
        message: 'This username is reserved. Please pick another handle.',
      }),
    contactNumber: optionalContactSchema,
    country: z.string().trim().min(2).max(60).optional().default('India'),
    stateName: z.string().trim().min(2, 'Select your State / Union Territory.').max(80),
    cityName: z.string().trim().min(2, 'Enter your City.').max(80),
    universityId: z
      .string()
      .trim()
      .optional()
      .nullable()
      .default('')
      .refine((v) => !v || UUID_REGEX.test(v), {
        message: 'Please select a valid university.',
      }),
    collegeName: z
      .string()
      .trim()
      .min(3, 'Please enter your college’s complete official name.')
      .max(180, 'College name must be under 180 characters.'),
    collegeId: z
      .string()
      .trim()
      .optional()
      .default('')
      .refine((v) => !v || UUID_REGEX.test(v), {
        message: 'Invalid college reference.',
      }),
    courseType: z.enum(COURSE_DEGREE_TYPES).optional().default('B.Tech'),
    degreeName: z.string().trim().max(100).optional().default(''),
    departmentName: z.string().trim().max(100).optional().default(''),
    enrollmentNumber: optionalEnrollmentSchema,
    branchId: z
      .string()
      .trim()
      .optional()
      .default('')
      .refine((v) => !v || UUID_REGEX.test(v), {
        message: 'Please select a valid engineering branch.',
      }),
    branchCode: z.string().trim().max(24).optional().default('CSE'),
    academicYear: z.coerce
      .number()
      .int()
      .min(1, 'Select academic year between 1 and 6.')
      .max(6, 'Select a valid academic year.'),
    graduationYear: z.coerce
      .number()
      .int()
      .min(2020, 'Select a valid graduation year.')
      .max(2036, 'Select a valid graduation year.')
      .optional()
      .default(new Date().getFullYear() + 3),
    currentSemester: z.coerce
      .number()
      .int()
      .min(1, 'Select current semester.')
      .max(12, 'Select a valid semester.'),
    skills: tagsArraySchema,
    interests: tagsArraySchema,
    bio: z.string().trim().max(280, 'Introduction must be under 280 characters.').optional().default(''),
    showCollegePublicly: z.boolean().default(true),
    showBranchPublicly: z.boolean().default(true),
    showSemesterPublicly: z.boolean().default(false),
  })
  .transform((data) => ({
    ...data,
    degreeName:
      data.degreeName.trim() || DEFAULT_DEGREE_NAME_BY_COURSE[data.courseType] || data.courseType,
  }));

export type OnboardingFormInput = z.input<typeof onboardingSchema>;
export type OnboardingFormValues = z.output<typeof onboardingSchema>;

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address.')
    .transform((val) => val.toLowerCase()),
  password: z.string().min(1, 'Please enter your password.'),
  rememberMe: z.boolean().default(true),
});

export type LoginFormInput = z.input<typeof loginSchema>;
export type LoginFormValues = z.output<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address.')
    .transform((val) => val.toLowerCase()),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[a-z]/, 'Include at least one lowercase letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const privacySettingsSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(100, 'Full name must be under 100 characters.')
    .optional(),
  username: z
    .string()
    .trim()
    .refine((val) => !val || isValidStudentUsername(val), {
      message: 'Username must be 3–30 chars (lowercase letters, numbers, _ or -) and not reserved.',
    })
    .optional(),
  bio: z.string().trim().max(280, 'Bio must be under 280 characters.'),
  courseType: z.enum(COURSE_DEGREE_TYPES).optional(),
  degreeName: z.string().trim().max(100).optional(),
  departmentName: z.string().trim().max(100).optional(),
  graduationYear: z.number().int().min(2020).max(2036).optional(),
  stateName: z.string().trim().max(80).optional(),
  cityName: z.string().trim().max(80).optional(),
  skills: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
  interests: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
  showCollegePublicly: z.boolean(),
  showBranchPublicly: z.boolean(),
  showSemesterPublicly: z.boolean(),
});

export const collegeRequestSchema = z.object({
  collegeName: z
    .string()
    .trim()
    .min(3, 'Enter the full institution name (at least 3 characters).')
    .max(160, 'College name must be under 160 characters.'),
  shortName: z.string().trim().max(60, 'Short name must be under 60 characters.').optional().default(''),
  country: z.string().trim().max(60).optional().default('India'),
  state: z.string().trim().min(2, 'Select state or union territory.').max(80),
  city: z.string().trim().min(2, 'Enter city name.').max(80),
  collegeType: z.enum(COLLEGE_TYPES).optional().default('Engineering Institute'),
  websiteUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .default('')
    .refine((val) => val.length === 0 || /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(val), {
      message: 'Enter a valid http/https website URL or leave blank.',
    }),
  supportingInfo: z.string().trim().max(1500, 'Keep supporting info under 1500 characters.').optional().default(''),
  requesterEmail: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine((val) => val.length === 0 || z.string().email().safeParse(val).success, {
      message: 'Enter a valid email address or leave blank.',
    }),
});

export type CollegeRequestInput = z.input<typeof collegeRequestSchema>;

export const themePreferencesSchema = z.object({
  mode: z.enum(['light', 'dark', 'system']),
  accent: z.enum(['blue', 'violet', 'emerald', 'orange']),
});

export const notificationPreferencesSchema = z.object({
  follows: z.boolean(),
  engagement: z.boolean(),
  teams: z.boolean(),
  college: z.boolean(),
  events: z.boolean(),
});
