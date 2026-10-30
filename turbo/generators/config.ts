import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PlopTypes } from "@turbo/gen";

type Runtime = "portable" | "browser" | "native";
type WorkspaceInput = { root: string; name: string; runtime: Runtime };

const workspaceRoot = process.cwd();
const packageNamePattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const configByRuntime: Record<Runtime, string> = {
  portable: "library",
  browser: "react",
  native: "node",
};

function validateName(name: string): string | true {
  return packageNamePattern.test(name)
    ? true
    : "Package name must be lowercase kebab-case (letters, digits, and single hyphens).";
}

export async function createWorkspace({ root, name, runtime }: WorkspaceInput): Promise<string> {
  const nameError = validateName(name);
  if (nameError !== true) throw new Error(nameError);
  if (!Object.hasOwn(configByRuntime, runtime)) {
    throw new Error("Runtime must be portable, browser, or native.");
  }

  const packageDir = path.join(root, "packages", name);
  try {
    await mkdir(packageDir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new Error(`Package ${name} already exists.`);
    }
    throw error;
  }

  const manifest = {
    name: `@dn/${name}`,
    version: "0.0.0",
    private: true,
    type: "module",
    main: "./dist/index.cjs",
    module: "./dist/index.mjs",
    types: "./dist/index.d.mts",
    exports: {
      ".": {
        import: {
          types: "./dist/index.d.mts",
          default: "./dist/index.mjs",
        },
        require: {
          types: "./dist/index.d.cts",
          default: "./dist/index.cjs",
        },
      },
    },
    scripts: {
      build: "tsdown",
      dev: "tsdown --watch",
      typecheck: "tsc --noEmit",
      test: "vitest run",
    },
    ...(runtime === "browser"
      ? { peerDependencies: { react: "^19.2.7", "react-dom": "^19.2.7" } }
      : {}),
    devDependencies: {
      tsdown: "catalog:",
      typescript: "catalog:",
      vitest: "catalog:",
      ...(runtime === "native" ? { "@types/node": "catalog:" } : {}),
      ...(runtime === "browser"
        ? {
            "@types/react": "catalog:",
            "@types/react-dom": "catalog:",
            react: "catalog:",
            "react-dom": "catalog:",
          }
        : {}),
    },
  };
  const tsconfig = {
    compilerOptions: {
      target: "ES2022",
      strict: true,
      skipLibCheck: true,
      esModuleInterop: true,
      forceConsistentCasingInFileNames: true,
      verbatimModuleSyntax: true,
      noEmit: true,
      module: runtime === "native" ? "NodeNext" : "ESNext",
      moduleResolution: runtime === "native" ? "NodeNext" : "Bundler",
      lib: runtime === "browser" ? ["ES2022", "DOM", "DOM.Iterable"] : ["ES2022"],
      ...(runtime === "browser" ? { jsx: "react-jsx" } : {}),
      rootDir: "src",
      types: runtime === "native" ? ["node"] : runtime === "browser" ? ["react"] : [],
    },
    include: ["src"],
    exclude: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  };
  const turbo = { extends: ["//"], tags: [runtime] };
  const tsdown = `import { defineConfig } from "tsdown";\n\nexport default defineConfig({\n  entry: ["src/index.ts"],\n  format: ["esm", "cjs"],\n  dts: true,\n  sourcemap: true,\n  clean: true,\n  outExtensions: ({ format }) => ({\n    js: format === "cjs" ? ".cjs" : ".mjs",\n    dts: format === "cjs" ? ".d.cts" : ".d.mts",\n  }),\n});\n`;
  const vitest = `import { defineConfig } from "vitest/config";\n\nexport default defineConfig({\n  test: {\n    environment: "node",\n    include: ["src/**/*.test.{ts,tsx}"],\n  },\n});\n`;

  try {
    await mkdir(path.join(packageDir, "src"));
    const files = {
      "package.json": `${JSON.stringify(manifest, null, 2)}\n`,
      "tsconfig.json": `${JSON.stringify(tsconfig, null, 2)}\n`,
      "turbo.json": `${JSON.stringify(turbo, null, 2)}\n`,
      "tsdown.config.mts": tsdown,
      "vitest.config.mts": vitest,
      "src/index.ts": "export {};\n",
      "src/index.test.ts":
        'import { test } from "vitest";\n\ntest.todo("define the package public contract before use");\n',
      "README.md": `# @dn/${name}\n\n${runtime} Data Navigator package. Replace the empty source entry with a public API and complete the pending contract test before publishing or consuming it.\n`,
    };
    for (const [relativePath, contents] of Object.entries(files)) {
      await writeFile(path.join(packageDir, relativePath), contents);
    }
  } catch (error) {
    await rm(packageDir, { recursive: true, force: true });
    throw error;
  }

  return `Created @dn/${name} (${runtime}). Run pnpm install before building.`;
}

export default function generator(plop: PlopTypes.NodePlopAPI): void {
  plop.setGenerator("package", {
    description: "Create a Data Navigator workspace package",
    prompts: [
      {
        type: "input",
        name: "name",
        message: "Package name (lowercase kebab-case)",
        validate: validateName,
      },
      {
        type: "list",
        name: "runtime",
        message: "Runtime",
        choices: ["portable", "browser", "native"],
      },
    ],
    actions: [
      async (answers) => {
        if (!answers?.name || !answers?.runtime) {
          throw new Error("Package name and runtime are required.");
        }
        return createWorkspace({
          root: workspaceRoot,
          name: String(answers.name),
          runtime: String(answers.runtime) as Runtime,
        });
      },
    ],
  });
}
