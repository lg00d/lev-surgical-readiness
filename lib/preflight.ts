export type PreflightSeverity = "blocker" | "warning";

export type PreflightRequirement = {
  id: string;
  label: string;
  detail: string;
  ownerRole: string;
  complete: boolean;
};

export type PreflightTeamMember = {
  id: string;
  role: string;
};

export type PreflightCase = {
  id: string;
  scheduledAt: string;
  status: string;
  roboticSystem: string;
  requirements: PreflightRequirement[];
  team: PreflightTeamMember[];
};

export type PreflightEquipment = {
  id: string;
  assignedCaseId: string | null;
  name: string;
  category: string;
  model: string;
  status: string;
  nextServiceAt: string;
  recallStatus: string;
};

export type PreflightIssue = {
  id: string;
  severity: PreflightSeverity;
  category: "Verification" | "Equipment" | "Team" | "Service" | "Recall";
  title: string;
  detail: string;
  ownerRole: string;
  dueLabel: string;
  sourceId: string;
};

export type PreflightSummary = {
  state: "blocked" | "attention" | "ready";
  score: number;
  hardStops: number;
  warnings: number;
  verifiedSignals: number;
  totalSignals: number;
  releaseEligible: boolean;
  issues: PreflightIssue[];
};

const requirementWeights: Array<[RegExp, number]> = [
  [/self-test|instrument set/i, 4],
  [/vision cart|sterile drape|energy device/i, 3],
  [/preference card/i, 2],
];

function requirementWeight(label: string) {
  return requirementWeights.find(([pattern]) => pattern.test(label))?.[1] ?? 2;
}

function hasRole(team: PreflightTeamMember[], role: RegExp) {
  return team.some((member) => role.test(member.role));
}

function validDate(value: string) {
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function requirementLabelForEquipment(category: string) {
  if (/robot/i.test(category)) return "Robot system self-test";
  if (/imag/i.test(category)) return "Vision cart connected";
  if (/energy/i.test(category)) return "Energy device available";
  return null;
}

export function evaluateCasePreflight(surgicalCase: PreflightCase, allEquipment: PreflightEquipment[]): PreflightSummary {
  const issues: PreflightIssue[] = [];
  let achievedWeight = 0;
  let totalWeight = 0;
  let verifiedSignals = 0;
  let totalSignals = 0;

  for (const requirement of surgicalCase.requirements) {
    const weight = requirementWeight(requirement.label);
    totalWeight += weight;
    totalSignals += 1;
    if (requirement.complete) {
      achievedWeight += weight;
      verifiedSignals += 1;
      continue;
    }
    issues.push({
      id: `requirement-${requirement.id}`,
      severity: "blocker",
      category: "Verification",
      title: requirement.label,
      detail: requirement.detail,
      ownerRole: requirement.ownerRole,
      dueLabel: "Before room release",
      sourceId: requirement.id,
    });
  }

  const assignedEquipment = allEquipment.filter((item) => item.assignedCaseId === surgicalCase.id);
  const assignedRobot = assignedEquipment.find((item) => /robot/i.test(item.category));
  totalWeight += 5;
  totalSignals += 1;
  if (!assignedRobot) {
    issues.push({
      id: `robot-${surgicalCase.id}`,
      severity: "blocker",
      category: "Equipment",
      title: "Robotic system assignment missing",
      detail: `${surgicalCase.roboticSystem} is requested, but no robotic asset is assigned to this case.`,
      ownerRole: "Biomed",
      dueLabel: "Assign now",
      sourceId: surgicalCase.id,
    });
  } else if (assignedRobot.status !== "ready") {
    issues.push({
      id: `equipment-${assignedRobot.id}`,
      severity: "blocker",
      category: "Equipment",
      title: `${assignedRobot.name} is not release-ready`,
      detail: `${assignedRobot.model} is marked ${assignedRobot.status.replaceAll("_", " ")}. Its self-test must be reverified after the asset returns to ready.`,
      ownerRole: "Biomed",
      dueLabel: "Immediate",
      sourceId: assignedRobot.id,
    });
  } else {
    achievedWeight += 5;
    verifiedSignals += 1;
  }

  for (const item of assignedEquipment) {
    if (item !== assignedRobot) {
      totalWeight += 3;
      totalSignals += 1;
      if (item.status === "ready") {
        achievedWeight += 3;
        verifiedSignals += 1;
      } else {
        issues.push({
          id: `equipment-${item.id}`,
          severity: "blocker",
          category: "Equipment",
          title: `${item.name} needs attention`,
          detail: `${item.model} is marked ${item.status.replaceAll("_", " ")}. The dependent verification has been reopened.`,
          ownerRole: requirementLabelForEquipment(item.category) === "Energy device available" ? "Device Rep" : "Biomed",
          dueLabel: "Before room release",
          sourceId: item.id,
        });
      }
    }

    totalWeight += 2;
    totalSignals += 1;
    if (item.recallStatus !== "clear") {
      issues.push({
        id: `recall-${item.id}`,
        severity: "blocker",
        category: "Recall",
        title: `${item.name} has an unresolved recall flag`,
        detail: "Remove the asset from the case or document the approved resolution before release.",
        ownerRole: "Biomed",
        dueLabel: "Immediate",
        sourceId: item.id,
      });
    } else {
      achievedWeight += 2;
      verifiedSignals += 1;
    }
  }

  const caseTime = validDate(surgicalCase.scheduledAt);
  for (const item of assignedEquipment) {
    totalWeight += 2;
    totalSignals += 1;
    const serviceTime = validDate(item.nextServiceAt);
    if (caseTime === null || serviceTime === null) {
      issues.push({
        id: `service-${item.id}`,
        severity: "warning",
        category: "Service",
        title: `${item.name} service evidence is incomplete`,
        detail: "Confirm the preventive-maintenance date before relying on this asset for the case.",
        ownerRole: "Biomed",
        dueLabel: "Review before case day",
        sourceId: item.id,
      });
      continue;
    }
    if (serviceTime < caseTime) {
      issues.push({
        id: `service-${item.id}`,
        severity: "blocker",
        category: "Service",
        title: `${item.name} service expires before the case`,
        detail: "Complete preventive service, document an approved extension, or assign another asset before room release.",
        ownerRole: "Biomed",
        dueLabel: "Before room release",
        sourceId: item.id,
      });
      continue;
    }
    achievedWeight += 2;
    verifiedSignals += 1;
    const days = Math.ceil((serviceTime - caseTime) / 86_400_000);
    if (days <= 30) {
      issues.push({
        id: `service-${item.id}`,
        severity: "warning",
        category: "Service",
        title: `${item.name} service window is approaching`,
        detail: `Preventive service is due ${days} day${days === 1 ? "" : "s"} after this case. Confirm the asset remains available for the schedule.`,
        ownerRole: "Biomed",
        dueLabel: "Review before case day",
        sourceId: item.id,
      });
    }
  }

  const requiredRoles: Array<{ role: RegExp; label: string; weight: number; severity: PreflightSeverity }> = [
    { role: /lead surgeon/i, label: "Lead surgeon", weight: 3, severity: "blocker" },
    { role: /charge rn|circulator/i, label: "Charge RN or circulator", weight: 3, severity: "blocker" },
    { role: /device representative/i, label: "Device representative", weight: 2, severity: "blocker" },
    { role: /or technician|scrub/i, label: "OR technician", weight: 1, severity: "warning" },
  ];

  for (const required of requiredRoles) {
    totalWeight += required.weight;
    totalSignals += 1;
    if (hasRole(surgicalCase.team, required.role)) {
      achievedWeight += required.weight;
      verifiedSignals += 1;
    } else {
      issues.push({
        id: `team-${surgicalCase.id}-${required.label.toLowerCase().replaceAll(" ", "-")}`,
        severity: required.severity,
        category: "Team",
        title: `${required.label} is unassigned`,
        detail: "Assign the role once; LEV will route only the work and exceptions that role owns.",
        ownerRole: "Charge RN",
        dueLabel: required.severity === "blocker" ? "Before room release" : "Before case day",
        sourceId: surgicalCase.id,
      });
    }
  }

  // Keep one actionable exception per root cause. An unavailable asset already
  // explains why its dependent verification cannot be completed, so presenting
  // both signals would add noise without giving the team another action.
  const invalidatedRequirements = new Set<string>();
  for (const item of assignedEquipment) {
    if (item.status === "ready") continue;
    const label = requirementLabelForEquipment(item.category);
    if (label) invalidatedRequirements.add(label);
  }
  if (!assignedRobot) invalidatedRequirements.add("Robot system self-test");

  for (const requirement of surgicalCase.requirements) {
    if (!invalidatedRequirements.has(requirement.label)) continue;
    totalWeight -= requirementWeight(requirement.label);
    totalSignals -= 1;
    if (!requirement.complete) continue;
    achievedWeight -= requirementWeight(requirement.label);
    verifiedSignals -= 1;
  }

  const actionableIssues = issues.filter((issue) =>
    issue.category !== "Verification" || !invalidatedRequirements.has(issue.title),
  );
  const hardStops = actionableIssues.filter((issue) => issue.severity === "blocker").length;
  const warnings = actionableIssues.length - hardStops;
  const score = Math.max(0, Math.min(100, Math.round((achievedWeight / Math.max(1, totalWeight)) * 100)));

  return {
    state: hardStops ? "blocked" : warnings ? "attention" : "ready",
    score,
    hardStops,
    warnings,
    verifiedSignals,
    totalSignals,
    releaseEligible: hardStops === 0,
    issues: actionableIssues.sort((a, b) => Number(b.severity === "blocker") - Number(a.severity === "blocker")),
  };
}
