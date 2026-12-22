// The stages of a Dockerfile, each with its base image, name and instructions.
export function stages(dockerfile) {
  const found = [];
  const instructions = dockerfile.replace(/\\\r?\n/g, ' ').split('\n').map((l) => l.trim());
  for (const line of instructions.filter((l) => l && !l.startsWith('#'))) {
    const from = line.match(/^FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?/i);
    if (from) found.push({ image: from[1], name: from[2], lines: [] });
    else found.at(-1)?.lines.push(line);
  }
  return found;
}

// The [uid, gid] the image runs as, or null: Kubernetes can only tell a numeric user is not root.
export function imageUser(dockerfile) {
  const users = (stages(dockerfile).at(-1)?.lines ?? []).filter((l) => /^USER\s/i.test(l));
  const numeric = users.at(-1)?.split(/\s+/)[1]?.match(/^([1-9]\d*)(?::([1-9]\d*))?$/);
  return numeric ? [Number(numeric[1]), Number(numeric[2] ?? numeric[1])] : null;
}
