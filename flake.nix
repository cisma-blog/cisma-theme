{
  description = "Cisma editorial Ghost 6 theme";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";
  };

  outputs =
    { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
      ];
      forAllSystems = nixpkgs.lib.genAttrs systems;
      version = (builtins.fromJSON (builtins.readFile ./theme/package.json)).version;
      npmDepsHash = "sha256-yJd8wfw9mwvQbEtH5jIlRxXFMPxu8jz/K8J2QSD0neg=";
      mkCleanThemeFileset =
        lib:
        let
          builtEntries =
            if builtins.pathExists ./theme/assets then
              builtins.map (name: lib.path.append ./theme/assets name) (
                builtins.filter (name: name == "built" || lib.hasPrefix "built." name) (
                  builtins.attrNames (builtins.readDir ./theme/assets)
                )
              )
            else
              [ ];
        in
        lib.fileset.difference ./theme (
          lib.fileset.unions (
            builtEntries ++ [ (lib.fileset.maybeMissing ./theme/partials/font-preload.hbs) ]
          )
        );
      mkPackageArgs = pkgs: {
        inherit version npmDepsHash;
        nodejs = pkgs.nodejs_22;
        npmFlags = [ "--ignore-scripts" ];
        env = {
          CISMA_BUILD_SHA = self.rev or (self.dirtyRev or "0000000-dirty");
        };
        buildPhase = ''
          runHook preBuild
          npm run build
          runHook postBuild
        '';
      };
    in
    {
      packages = forAllSystems (
        system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
          inherit (pkgs) lib;
        in
        {
          default = pkgs.buildNpmPackage (
            mkPackageArgs pkgs
            // {
              pname = "cisma-theme";

              src = lib.fileset.toSource {
                root = ./.;
                fileset = lib.fileset.unions [
                  (mkCleanThemeFileset lib)
                  ./scripts/build.mjs
                  ./package.json
                  ./package-lock.json
                  ./LICENSE
                  ./THIRD_PARTY_NOTICES.md
                ];
              };

              installPhase = ''
                runHook preInstall
                node --input-type=module -e "import { copyThemeFiles } from './scripts/build.mjs'; copyThemeFiles({ dest: process.env.out });"
                runHook postInstall
              '';

              meta = {
                description = "Editorial Ghost 6 theme for long-form reading and disciplined typography";
                homepage = "https://github.com/cisma-blog/cisma-theme";
                license = with lib.licenses; [
                  mit
                  ofl
                ];
                platforms = systems;
              };
            }
          );
        }
      );

      formatter = forAllSystems (system: nixpkgs.legacyPackages.${system}.nixfmt);

      apps = forAllSystems (
        system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
          testRunner = pkgs.writeShellApplication {
            name = "cisma-theme-test";
            runtimeInputs = [
              pkgs.nodejs_22
              pkgs.git
              pkgs.zip
              pkgs.unzip
            ];
            text = ''
              exec node "${./scripts/test-runner.mjs}" "$@"
            '';
          };
        in
        {
          test = {
            type = "app";
            program = "${testRunner}/bin/cisma-theme-test";
            meta.description = "Run checks affected by git diff (--all for full suite, --list to preview)";
          };
        }
      );

      checks = forAllSystems (
        system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
          inherit (pkgs) lib;
        in
        {
          default = pkgs.buildNpmPackage (
            mkPackageArgs pkgs
            // {
              pname = "cisma-theme-check";

              src = lib.fileset.toSource {
                root = ./.;
                fileset = lib.fileset.unions [
                  (mkCleanThemeFileset lib)
                  ./AGENTS.md
                  ./CLAUDE.md
                  ./README.md
                  ./DESIGN.md
                  ./GLOSSARY.md
                  ./SECURITY.md
                  ./CHANGELOG.md
                  ./docs
                  ./routes.example.yaml
                  ./scripts
                  ./playwright.component.config.js
                  ./playwright.visual.config.js
                  ./tests/helpers
                  ./tests/unit
                  ./tests/component
                  ./tests/visual/fixtures.js
                  ./tests/visual/visual.spec.js
                  ./.github
                  ./.npmrc
                  ./.nvmrc
                  ./package.json
                  ./package-lock.json
                  ./LICENSE
                  ./THIRD_PARTY_NOTICES.md
                ];
              };

              nativeBuildInputs = [
                pkgs.git
                pkgs.zip
                pkgs.unzip
              ];

              doCheck = true;
              checkPhase = ''
                runHook preCheck
                npm run lint
                npm run test:unit
                npm run test:contrast
                npm run test:theme
                runHook postCheck
              '';

              installPhase = ''
                runHook preInstall
                touch "$out"
                runHook postInstall
              '';
            }
          );
        }
      );

      devShells = forAllSystems (
        system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
        in
        {
          default = pkgs.mkShell {
            packages = [
              pkgs.nodejs_22
              pkgs.zip
            ];
          };
        }
      );
    };
}
