import { execFileSync } from "node:child_process";
import { docker, hasImage } from "../packages/core/sandbox.js";

export const image = "node:24-alpine";
const status = docker();
export const dockerReady = status.available && hasImage(status.program, image);
// The CI job on Linux must not pass by skipping the isolation tests.
if (!dockerReady && process.env.PRUMO_REQUIRE_DOCKER)
  throw Error("Docker com a imagem " + image + " é obrigatório aqui");

export function repository(root: string) {
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, stdio: "ignore" });
  git("init", "--initial-branch=main");
  git("add", "-A");
  git(
    "-c",
    "user.name=Teste",
    "-c",
    "user.email=teste@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "--allow-empty",
    "-m",
    "base",
  );
}
