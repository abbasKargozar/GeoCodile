import base64
import io
import math
import xml.etree.ElementTree as ET

SVG = "http://www.w3.org/2000/svg"
MAX_SVG_CHARACTERS = 24_000_000
MAX_SVG_TAGS = 300_000
ET.register_namespace("", SVG)


class ExportDependencyError(RuntimeError):
    pass


def load_cairosvg():
    try:
        import cairosvg
    except (ImportError, OSError) as exc:
        raise ExportDependencyError("Plot export requires CairoSVG and the Cairo native library. For desktop installations, reinstall or update GeoCodile; for source installations, install the dependencies listed in DESKTOP.md.") from exc
    return cairosvg


def export_spider(payload):
    markup = payload.get("svg")
    if not isinstance(markup, str) or "<!" in markup:
        raise ValueError("Invalid SVG diagram.")
    if len(markup) > MAX_SVG_CHARACTERS:
        raise ValueError("SVG diagram exceeds the 24 million character export limit; reduce the number of samples or plotted elements.")
    if markup.count("<") > MAX_SVG_TAGS:
        raise ValueError("SVG diagram exceeds the 300,000 tag export limit; reduce the number of samples or plotted elements.")
    try:
        diagram = ET.fromstring(markup)
    except ET.ParseError as exc:
        raise ValueError("Invalid SVG diagram.") from exc
    allowed = {"svg", "g", "title", "rect", "text", "tspan", "line", "path", "polygon", "polyline", "circle"}
    for element in diagram.iter():
        if not element.tag.startswith(f"{{{SVG}}}") or element.tag.split("}", 1)[1] not in allowed:
            raise ValueError("Unsupported SVG element.")
        for name, value in element.attrib.items():
            if name.lower().endswith("href") or name.lower().startswith("on") or name.lower() == "style" or "url(" in value.lower():
                raise ValueError("External SVG resources are not supported.")
    if diagram.tag != f"{{{SVG}}}svg":
        raise ValueError("Invalid SVG diagram.")
    try:
        viewbox = [float(value) for value in diagram.attrib["viewBox"].replace(",", " ").split()]
    except (KeyError, ValueError) as exc:
        raise ValueError("Invalid SVG view box.") from exc
    if len(viewbox) != 4 or not all(math.isfinite(value) for value in viewbox) or not all(0 < value <= 100000 for value in viewbox[2:]):
        raise ValueError("Invalid SVG view box.")

    settings = payload.get("settings") or {}
    if not isinstance(settings, dict):
        raise ValueError("Invalid export settings.")
    output_format = settings.get("format", "png")
    if output_format not in ("png", "jpeg", "tiff", "svg", "pdf"):
        raise ValueError("Unsupported export format.")
    try:
        dpi = float(settings.get("dpi", 300))
    except (ValueError, TypeError) as exc:
        raise ValueError("Export DPI must be between 72 and 600.") from exc
    if not math.isfinite(dpi) or not 72 <= dpi <= 600:
        raise ValueError("Export DPI must be between 72 and 600.")
    size = settings.get("output_size")
    if size is None:
        inches = [viewbox[2] / 96, viewbox[3] / 96]
    else:
        if not isinstance(size, dict) or size.get("unit") not in ("mm", "in", "px"):
            raise ValueError("Invalid output dimensions or unit.")
        try:
            dimensions = [float(size[key]) for key in ("width", "height")]
        except (KeyError, ValueError, TypeError) as exc:
            raise ValueError("Output width and height must be numbers.") from exc
        if any(not math.isfinite(value) or value <= 0 for value in dimensions):
            raise ValueError("Output width and height must be positive.")
        if size["unit"] == "px" and any(not value.is_integer() for value in dimensions):
            raise ValueError("Pixel dimensions must be whole numbers.")
        divisor = {"mm": 25.4, "in": 1, "px": dpi}[size["unit"]]
        inches = [value / divisor for value in dimensions]
    if any(value < 0.1 or value > 100 for value in inches):
        raise ValueError("Output dimensions must be between 0.1 and 100 inches.")
    pixels = [round(value * dpi) for value in inches]
    if output_format in ("png", "jpeg", "tiff") and (max(pixels) > 20000 or math.prod(pixels) > 80_000_000):
        raise ValueError("Raster output exceeds 80 megapixels or 20,000 pixels per side; reduce the size or DPI.")

    page = ET.Element(f"{{{SVG}}}svg", {"width": f"{inches[0]}in", "height": f"{inches[1]}in", "viewBox": f"0 0 {inches[0] * 96} {inches[1] * 96}"})
    ET.SubElement(page, f"{{{SVG}}}rect", {"width": "100%", "height": "100%", "fill": "white"})
    diagram.attrib.update({"width": "100%", "height": "100%", "x": "0", "y": "0", "preserveAspectRatio": "xMidYMid meet"})
    page.append(diagram)
    svg = ET.tostring(page, encoding="utf-8", xml_declaration=True)
    if output_format == "svg":
        content = svg
    elif output_format == "pdf":
        cairosvg = load_cairosvg()
        content = cairosvg.svg2pdf(bytestring=svg)
    else:
        cairosvg = load_cairosvg()
        from PIL import Image

        png = cairosvg.svg2png(bytestring=svg, output_width=pixels[0], output_height=pixels[1])
        with Image.open(io.BytesIO(png)) as image:
            output = io.BytesIO()
            if output_format == "jpeg":
                image = image.convert("RGB")
            image.save(output, format={"png": "PNG", "jpeg": "JPEG", "tiff": "TIFF"}[output_format], dpi=(dpi, dpi))
            content = output.getvalue()
    return {"image": base64.b64encode(content).decode("ascii")}
