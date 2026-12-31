// Finishes seen in close views of IKB. The granite and the cut stone use the same weathering
// across adjacent faces, including where a window cuts a wall into several pieces.
export const IKB_MATERIALS = `
  uniform sampler2D tTreeRow;
  uniform float uYear;

  vec3 masonry(vec3 colour, vec2 metres, bool granite) {
    float damp = vnoise(metres * vec2(1.8, .42));
    float age = vnoise(metres * vec2(.28, .62));
    float stain = smoothstep(.32, .91, .53 * age + .47 * damp);
    // Vertical streaks and a darker, damp base.
    float drip = vnoise(metres * vec2(5., .31));
    float base = 1. - smoothstep(87.6, 88.3 + damp, metres.y);
    stain = min(1., stain + .22 * base + .23 * smoothstep(.6,.93,drip));
    if (granite) {
      // The pale, warm joints in the source patch are much darker around the west doorway.
      float joint = smoothstep(.025, .093, colour.r - colour.b);
      colour = max(vec3(.155), (colour - .51) * 1.17 + .48);
      colour *= 1. - .85 * joint;
      colour = mix(colour, vec3(dot(colour, vec3(.3,.6,.1))), .48);
    } else {
      // Courses of sawn stone. Fade the fine joints as they fall below a pixel.
      vec2 size = vec2(.88, .39);
      vec2 p = metres / size;
      p.x += .5 * mod(floor(p.y), 2.);
      vec2 edge = abs(fract(p + .5) - .5) * size;
      float px = max(.002, max(fwidth(metres.x), fwidth(metres.y)));
      float seam = 1. - smoothstep(.008 - px, .008 + px, min(edge.x,edge.y));
      colour *= (.84 + .23 * hash1(floor(p))) * (1. - .63 * seam * (1. - smoothstep(.03,.09,px)));
    }
    return colour * mix(vec3(1.04), vec3(.34,.327,.30), stain);
  }

  // Round columns and ceiling lamps seen through the glass beside the East Mall doors.
  // Project into the lobby just behind the panes so they slide past the frames as you walk by.
  vec3 lobbyLight(vec2 pane, vec3 view, float px) {
    vec2 behind = pane + view.xy * (1.1 / -view.z);
    float column = (abs(behind.x) - 5.25) / .46;
    float edge = 1. - smoothstep(.84,1.,abs(column));
    vec3 light = vec3(.105,.144,.146) * edge * (.76 - .5 * column) * smoothstep(-.2,.3,behind.y);
    if (view.y > .01) {
      float t = (4.65 - pane.y) / view.y;
      vec2 bulb = vec2(pane.x + view.x * t, -view.z * t);
      float dist = length(mod(bulb,vec2(1.56,1.8)) - vec2(.78,.9));
      float lamp = 1. - smoothstep(.035,.075 + px,dist);
      if (t > 0. && bulb.y < 5.5) light += vec3(2.,1.38,.57) * lamp;
    }
    return light;
  }

  // Project into IKB's south/west grid. Distances and crown heights are rounded from the
  // campus tree scan. The East Mall trees stand in two rows with a gap at the flags.
  vec3 canopy(vec3 colour, vec2 row, vec2 tree, float facing) {
    vec2 uv = vec2((row.x-tree.x)/tree.y+.5,row.y/tree.y);
    if (max(abs(uv.x-.5),abs(uv.y-.5)) >= .5) return colour;
    if (tree.x < 0.) uv.x = 1.-uv.x;
    vec2 atlas = vec2(textureSize(tTreeRow, 0));
    vec4 leaf = texture2D(tTreeRow, clamp(uv,.002,.998) * vec2(atlas.y/atlas.x,1.), -.5);
    float edge = 1.-smoothstep(.42,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
    return mix(colour, vec3(.15) + .7 * leaf.rgb, .9 * edge * leaf.a * smoothstep(.15,.48,facing));
  }

  vec2 eastTree(float s) {
    if (s < -49.) return s < -57. ? vec2(-60.,19.) : vec2(-54.,10.);
    if (s < 0.) return s < -33. ? vec2(-45.,14.) : vec2(-22.,17.);
    if (s < 32.) return s < 19. ? vec2(13.,14.) : vec2(25.,17.);
    return s < 44. ? vec2(40.,14.) : vec2(48.,12.);
  }

  // The clock tower across the plaza stands at (-18.6, 70) in this grid. Its
  // reflection disappears with the tower when rewinding past its map year.
  vec3 plaza(vec3 colour, vec3 p, vec3 ray) {
    if (uYear <= 1967.) return colour;
    vec3 hit = p + ray * ((68.-p.z)/ray.z);
    vec2 face = vec2(hit.x+18.6,hit.y-117.65);
    float border = max(abs(face.x)-2.1,abs(face.y+13.5)-17.5);
    float stone = .28 + .06*smoothstep(-1.8,-1.5,face.x);
    float dial = 1.-smoothstep(1.25,1.45,length(face));
    return mix(colour,vec3(stone + .64*dial), (1.-smoothstep(-.12,.12,border))*smoothstep(1967.,1968.,uYear));
  }

  vec3 reflectedRow(vec3 ray, vec3 tangent, float facing, float seed) {
    if (uLampsOn >= 1.) return vec3(1.);
    vec2 south = vec2(.4808,.8768), west = vec2(-.8768,.4808);
    vec2 offset = vWP.xz + vec2(14.,222.);
    vec3 p = vec3(dot(offset,south),vWP.y,dot(offset,west));
    vec3 dir = vec3(dot(ray.xz,south),ray.y,dot(ray.xz,west));
    // A slight change of tilt from pane to pane breaks the outline at mullions.
    dir.xy += (seed-.5)*vec2(.008,.012);
    vec3 colour = mix(vec3(.43,.54,.56), vec3(1.), smoothstep(-.12,.08,dir.y));
    if (abs(dot(tangent.xz,south)) < .9 || abs(dir.z) < .16) return colour;
    if (dir.z > 0.) {
      colour = plaza(colour,p,dir);
      vec2 row = p.xy + dir.xy*((53.-p.z)/dir.z) - vec2(0.,86.4);
      vec2 tree = row.x < -27. ? vec2(-41.,17.) : (row.x < 0. ? vec2(-16.,7.) : vec2(15.,8.));
      return canopy(colour,row,tree,facing);
    }
    vec2 farRow = p.xy + dir.xy*((-54.-p.z)/dir.z) - vec2(0.,85.);
    vec2 tree = farRow.x < -12. ? vec2(-20.,13.) : (farRow.x < 1. ? vec2(-5.,17.) : vec2(7.,16.));
    colour = canopy(colour,farRow,tree,facing);
    vec2 nearRow = p.xy + dir.xy*((-41.-p.z)/dir.z) - vec2(0.,85.);
    return canopy(colour,nearRow,eastTree(nearRow.x),facing);
  }
`
