import type { CodegenConfig } from "@graphql-codegen/cli";

const config: CodegenConfig = {
  schema: "docs/reference/headless-schema.graphql",
  documents: ["src/lib/shoptet/queries/**/*.ts"],
  ignoreNoDocuments: true,
  generates: {
    "src/lib/shoptet/gql/": {
      preset: "client",
      presetConfig: { fragmentMasking: false },
      config: { useTypeImports: true, avoidOptionals: false },
    },
  },
};

export default config;
