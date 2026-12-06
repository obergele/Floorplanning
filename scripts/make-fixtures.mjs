// Generates synthetic, made-up floor plans for tests. Never replace these with real plans.
import { mkdirSync, writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { strToU8, zipSync } from 'fflate'

const OUT = new URL('../tests/fixtures/', import.meta.url)

// ---------- synthetic-plan.png (1200 × 800 px, RGB) ----------
// Dimension line (100, 60)–(1100, 60) = 10 000 mm.
// Outer walls: rectangle (150, 150)–(1050, 650), 8 px thick. Partition at x = 600.
const W = 1200
const H = 800
const pixels = Buffer.alloc(W * H * 3, 0xff)

function fillRect(x0, y0, x1, y1) {
  for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) {
    for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) {
      const i = (y * W + x) * 3
      pixels[i] = 0x1f
      pixels[i + 1] = 0x1f
      pixels[i + 2] = 0x1f
    }
  }
}
const hLine = (x0, x1, y, t) => fillRect(x0, y - Math.floor(t / 2), x1, y + Math.ceil(t / 2))
const vLine = (x, y0, y1, t) => fillRect(x - Math.floor(t / 2), y0, x + Math.ceil(t / 2), y1)

hLine(100, 1100, 60, 2)
vLine(100, 50, 71, 2)
vLine(1100, 50, 71, 2)
hLine(150, 1050, 150, 8)
hLine(150, 1050, 650, 8)
vLine(150, 146, 654, 8)
vLine(1050, 146, 654, 8)
vLine(600, 150, 650, 4)

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

function encodePng() {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(W, 0)
  header.writeUInt32BE(H, 4)
  header[8] = 8 // bit depth
  header[9] = 2 // colour type: RGB
  const stride = W * 3 + 1
  const raw = Buffer.alloc(stride * H)
  for (let y = 0; y < H; y++) {
    raw[y * stride] = 0 // filter: none
    pixels.copy(raw, y * stride + 1, y * W * 3, (y + 1) * W * 3)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// ---------- synthetic-plan.pdf (2 pages, vector lines and Helvetica text) ----------
function encodePdf(pages) {
  const fontObject = 3 + pages.length * 2
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>']
  const kids = pages.map((_, i) => `${3 + i * 2} 0 R`).join(' ')
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`)
  pages.forEach((content, i) => {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Contents ${4 + i * 2} 0 R ` +
        `/Resources << /Font << /F1 ${fontObject} 0 R >> >> >>`,
    )
    objects.push(
      `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    )
  })
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')

  let out = '%PDF-1.4\n'
  const offsets = []
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'))
    out += `${i + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = Buffer.byteLength(out, 'latin1')
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}

const page1 = [
  '2 w',
  '60 540 m 780 540 l S',
  '60 530 m 60 550 l S',
  '780 530 m 780 550 l S',
  '6 w',
  '100 100 m 740 100 l 740 480 l 100 480 l h S',
  '3 w',
  '420 100 m 420 480 l S',
  'BT /F1 18 Tf 380 555 Td (10000) Tj ET',
  'BT /F1 12 Tf 100 60 Td (Synthetic plan - page 1) Tj ET',
].join('\n')

const page2 = [
  '6 w',
  '150 150 m 690 150 l 690 450 l 150 450 l h S',
  'BT /F1 12 Tf 150 60 Td (Synthetic plan - page 2) Tj ET',
].join('\n')

mkdirSync(OUT, { recursive: true })
writeFileSync(new URL('synthetic-plan.png', OUT), encodePng())
writeFileSync(new URL('synthetic-plan.pdf', OUT), encodePdf([page1, page2]))
writeFileSync(new URL('corrupt.pdf', OUT), 'This is not a PDF file.\n')
// ---------- many-walls.floorplan (spec §13 performance target: 500 walls, 300 furniture items, no scan) ----------
function manyWallsProject() {
  const walls = []
  for (let i = 0; i < 250; i++) {
    const x = (i % 25) * 4000
    const y = Math.floor(i / 25) * 4000
    const wall = { thickness: 200, height: 2600, kind: 'partition' }
    walls.push({ id: `h${i}`, a: { x, y }, b: { x: x + 3500, y }, ...wall })
    walls.push({ id: `v${i}`, a: { x, y }, b: { x, y: y + 3500 }, ...wall })
  }
  // 300 furniture items for the spec §13 target, two per grid cell in the first 50 cells.
  const catalogIds = [
    'singleBed',
    'sofa',
    'diningTable',
    'chair',
    'stove',
    'toilet',
    'bathtub',
    'box',
  ]
  const furniture = []
  for (let i = 0; i < 300; i++) {
    const cell = i % 250
    furniture.push({
      id: `f${i}`,
      catalogId: catalogIds[i % catalogIds.length],
      position: {
        x: (cell % 25) * 4000 + (i < 250 ? 1200 : 2600),
        y: Math.floor(cell / 25) * 4000 + 1750,
      },
      rotationDeg: (i % 4) * 90,
      width: 800,
      depth: 600,
    })
  }
  const now = '2026-01-01T00:00:00.000Z'
  return {
    schemaVersion: 1,
    id: 'fixture-many-walls',
    name: 'Performance check (500 walls, 300 furniture items)',
    createdAt: now,
    updatedAt: now,
    northAngle: 0,
    defaultWallHeight: 2600,
    base: { walls, openings: [] },
    variants: [
      {
        id: 'fixture-current',
        name: 'Current',
        demolishedBaseWallIds: [],
        demolishedBaseOpeningIds: [],
        walls: [],
        openings: [],
        units: [],
        rooms: [],
        furniture,
      },
    ],
  }
}

// A fixed time, so every run writes the same bytes. Zip stores local time, so build the date from
// local fields: then the bytes do not depend on the time zone either.
const ZIP_MTIME = new Date(2026, 0, 1)

writeFileSync(
  new URL('many-walls.floorplan', OUT),
  zipSync({ 'project.json': strToU8(JSON.stringify(manyWallsProject())) }, { mtime: ZIP_MTIME }),
)

console.log('Wrote synthetic fixtures to tests/fixtures/')
