import { checkBuild } from "./course-catalog.ts";
checkBuild(process.argv[2] ?? "public");
