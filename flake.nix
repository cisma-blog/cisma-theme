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
    in
    {
      packages = forAllSystems (
        system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
          inherit (pkgs) lib;
        in
        {
          default = pkgs.buildNpmPackage {
            pname = "cisma-theme";
            inherit version;

            src = lib.fileset.toSource {
              root = ./.;
              fileset = lib.fileset.unions [
                ./theme
                ./scripts/build.mjs
                ./package.json
                ./package-lock.json
                ./LICENSE
                ./THIRD_PARTY_NOTICES.md
              ];
            };

            nodejs = pkgs.nodejs_22;
            npmDepsHash = "sha256-yJd8wfw9mwvQbEtH5jIlRxXFMPxu8jz/K8J2QSD0neg=";
            npmFlags = [ "--ignore-scripts" ];

            env = {
              CISMA_BUILD_SHA = self.rev or (self.dirtyRev or "0000000-dirty");
            };

            buildPhase = ''
              runHook preBuild
              npm run build
              runHook postBuild
            '';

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
          };
        }
      );
    };
}
