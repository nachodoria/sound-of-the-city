# Planet source assets

The sources the planet's runtime models are baked from. Nothing here is served.

- `planet.source.glb`: the globe model. Only its positions are used.
- `textures/`: lossless palette PNGs. These are albedo, night lights and land mask, cloud density, and a country index map.

After changing anything here, run:

```bash
npm run bake:planet
```

This writes two files to `public/planet/models/`:

| File | What's in it | When it loads |
| --- | --- | --- |
| `planet.glb` | The globe mesh and all four textures, with their sampling baked into glTF samplers | Before the first frame |
| `planet-hd.glb` | A dense cube-sphere for the zoomed-in horizon | Once the globe is drawn |

The meshes are position-only, quantized and meshopt-compressed. The textures stay lossless PNG. KTX2/Basis would blur the pixel-art palette and corrupt the country index map, which needs exact values.
