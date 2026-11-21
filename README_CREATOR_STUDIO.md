# AD5X Studio — Creator Studio update

## New creator modes

- **Photo:** keeps a preview of the imported original image; offers Funko Pop, stylized doll, stylized realistic and bust presets; default height 10 cm; calculated proportional width/depth; optional support base; height edits rescale a generated model proportionally.
- **Drawing:** imports a drawing/image and converts it into a closed height-map relief mesh with optional support plate; default height 10 cm and proportional width.
- **From scratch:** adds triangle, rectangle, cone, circle, oval, bow, line, square, arrow, star, sphere and cylinder primitives; allows per-object preview color; adds extruded name/number text and converts freehand canvas drawing into relief; optional base and overall target height.

## Important technical scope

The photo mode currently builds a parametric stylized figurine using colors sampled from the photo. It is a local preview/prototype and **does not reconstruct the person's identity, facial geometry, clothing details or hidden sides**. Faithful image-to-3D generation requires connecting an external AI 3D-generation service or a local inference model. No API credentials or paid provider are included in this source package.

The drawing mode creates a printable relief/height-map from the imported image; it does not infer arbitrary hidden depth or automatically separate every colored region into independent parts. For multicolor printing, inspect material assignments in Orca-Flashforge after exporting 3MF.

## Build

Open the `AD5XStudio` folder in Android Studio or Code on the Go and build the debug APK. This update modifies the WebView HTML/Three.js editor; Android native bridge APIs remain unchanged. The app still loads Three.js modules from jsDelivr, so the first load requires internet access.

## Validation status

JavaScript module syntax was checked with Node.js. An Android Gradle build and on-device test were not run in this environment. Test import, preview, scale, color, STL/3MF export and PDF generation on the target phone before relying on the files for printing.
