export function membersLabel(count: number): string {
  return count === 1 ? "1 student" : `${count} students`;
}

/** "Class 9 · 24 students", or just the count when the group has no class. */
export function groupDetails(group: {
  class_level: number | null;
  member_count: number;
}): string {
  return [
    group.class_level === null ? null : `Class ${group.class_level}`,
    membersLabel(group.member_count),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "Teacher · Ms Rao · Class 9": who runs a group a student is in. */
export function describeGroup(group: {
  owner_name: string;
  class_level: number | null;
}): string {
  return [
    "Teacher",
    group.owner_name,
    group.class_level === null ? null : `Class ${group.class_level}`,
  ]
    .filter(Boolean)
    .join(" · ");
}
