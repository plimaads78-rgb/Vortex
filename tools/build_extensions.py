"""Gera as versões da extensão para Firefox e Tor Browser a partir da extensão do Chrome.

Uso: python tools/build_extensions.py <pasta de saída>
Cria: extension-firefox/ (pasta, para instalação manual), extension-firefox.xpi e extension-tor.xpi.
"""
import json
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "extension"
IDS = {"firefox": "vortex@vortex.local", "tor": "vortex-tor@vortex.local"}


def gecko_manifest(kind: str) -> dict:
    """Firefox e Tor Browser recebem a extensão em Manifest V2: lá as permissões de site são concedidas na
    instalação (no V3 o Firefox exige um clique do usuário) e o script de fundo fica sempre ativo — o que o
    Tor Browser precisa para deixar só a conversa com o Vortex sair direto para 127.0.0.1."""
    m = json.loads((SRC / "manifest.json").read_text(encoding="utf-8"))
    m["manifest_version"] = 2
    m["background"] = {"scripts": ["build.js", "common.js", "ytdata.js", "background.js"], "persistent": True}
    # Firefox: os dados do player do YouTube são lidos pelo próprio script de conteúdo (wrappedJSObject)
    # scripts no "mundo" da página (Manifest V3) ficam de fora no V2 do Firefox
    m["content_scripts"] = [cs for cs in m.get("content_scripts", []) if cs.get("world") != "MAIN"]
    for cs in m.get("content_scripts", []):
        if "content.js" in cs.get("js", []) and "ytdata.js" not in cs["js"]:
            cs["js"] = ["ytdata.js"] + cs["js"]
    m["browser_specific_settings"] = {"gecko": {"id": IDS[kind], "strict_min_version": "115.0"}}
    if "options_page" in m:
        m["options_ui"] = {"page": m.pop("options_page"), "open_in_tab": True}
    if "action" in m:
        m["browser_action"] = m.pop("action")
    # "scripting" é do Manifest V3: no V2 o Firefox usa tabs.executeScript (e o YouTube é lido pelo script de conteúdo)
    perms = [p for p in m.get("permissions", []) if p not in ("webNavigation", "scripting")] + ["webNavigation"]
    perms += [h for h in m.pop("host_permissions", []) if h not in perms]
    if kind == "tor" and "proxy" not in perms:
        perms.append("proxy")    # só para falar com o Vortex em 127.0.0.1 sem passar pela rede Tor
    m["permissions"] = perms
    if kind == "tor":
        m["name"] = "Vortex Downloader (Tor)"
    return m


# No Firefox, as funções "chrome.*" do Manifest V2 só aceitam callback; as "browser.*" devolvem promessas,
# que é o que o código da extensão usa. O pacote do Firefox/Tor passa a usar "browser" no lugar de "chrome".
GECKO_BUILD_JS = """var VORTEX_BUILD = { browser: "KIND" };
if (typeof browser !== "undefined" && browser.runtime) {
  try { Object.defineProperty(globalThis, "chrome", { value: browser, configurable: true, writable: true }); }
  catch (e) { try { globalThis.chrome = browser; } catch (e2) { /* mantém o original */ } }
}
"""


def build(kind: str, out: Path) -> Path:
    folder = out / f"extension-{kind}"
    shutil.rmtree(folder, ignore_errors=True)
    shutil.copytree(SRC, folder, ignore=shutil.ignore_patterns("pair.json", "*.md"))
    (folder / "manifest.json").write_text(json.dumps(gecko_manifest(kind), ensure_ascii=False, indent=2), encoding="utf-8")
    (folder / "build.js").write_text(GECKO_BUILD_JS.replace("KIND", kind), encoding="utf-8")
    xpi = out / f"extension-{kind}.xpi"
    with zipfile.ZipFile(xpi, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(folder.rglob("*")):
            if f.is_file():
                z.write(f, f.relative_to(folder).as_posix())
    return xpi


def main():
    out = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "dist")
    out.mkdir(parents=True, exist_ok=True)
    for kind in ("firefox", "tor"):
        print("gerado:", build(kind, out))
    shutil.rmtree(out / "extension-tor", ignore_errors=True)   # Tor só precisa do pacote .xpi


if __name__ == "__main__":
    main()
