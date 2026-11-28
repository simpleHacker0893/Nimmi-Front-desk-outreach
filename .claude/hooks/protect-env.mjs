// PreToolUse guard: blocks agents from reading or writing .env files (keys live there).
// .env.example (a template with no values) stays allowed.
let raw = "";
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  let input = {};
  try { input = JSON.parse(raw); } catch { process.exit(0); }
  const t = input.tool_input ?? {};
  const target = [t.file_path, t.path, t.command, t.pattern].filter(Boolean).join(" ");
  const hitsEnv = /(^|[\s/\\"'=])\.env(\.[\w-]+)?(?=$|[\s"';|&>])/.test(target);
  const onlyExample = /\.env\.example/.test(target) && !/\.env(?!\.example)(\.[\w-]+)?(?=$|[\s"';|&>])/.test(target.replace(/\.env\.example/g, ""));
  if (hitsEnv && !onlyExample) {
    console.error("Blocked: .env files hold secrets and are off-limits to agents. Ask the human, or use .env.example for variable names.");
    process.exit(2);
  }
  process.exit(0);
});
