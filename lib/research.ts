export const researchRoles = [
  "Perioperative / OR nurse",
  "Surgical technologist",
  "Sterile processing professional",
  "Biomed / healthcare technology management",
  "Device representative / clinical specialist",
  "Surgeon / advanced practice provider",
  "OR leadership / administration",
  "Healthcare IT / informatics",
  "Student / educator",
  "Other healthcare or operations role",
] as const;

export const experienceRanges = [
  "Exploring the field / student",
  "Less than 2 years",
  "2–5 years",
  "6–10 years",
  "11–20 years",
  "More than 20 years",
] as const;

export const workSettings = [
  "Hospital operating room",
  "Ambulatory surgery center",
  "Sterile processing department",
  "Biomed / clinical engineering",
  "Medical-device company or vendor",
  "Healthcare IT / administration",
  "Education / training",
  "Not currently working in healthcare",
  "Other",
] as const;

export const blockerOptions = [
  "Equipment availability or service status",
  "Missing trays, instruments, or disposables",
  "Staffing or role assignment",
  "Device representative access or credentialing",
  "Schedule or room changes",
  "Duplicate checklists or data entry",
  "Unclear ownership and follow-up",
  "Recall or expiration visibility",
  "Outdated preference cards",
  "Systems that do not communicate",
] as const;

export const toolOptions = [
  "EHR or surgical scheduling system",
  "Sterile processing / tray system",
  "Vendor or credentialing portal",
  "Spreadsheets",
  "Email, text, or phone calls",
  "Whiteboard, paper, or printed checklist",
  "A purpose-built readiness platform",
  "I am not sure",
] as const;

export const featureOptions = [
  "One exception queue across teams",
  "Automatic reopening of stale verification",
  "A clear owner and next action for every blocker",
  "Equipment service and recall checks",
  "An attributable readiness audit trail",
  "Integration with systems already in use",
  "A cross-vendor view of robotic case readiness",
] as const;

export const testerInterestOptions = ["yes", "maybe", "no"] as const;
