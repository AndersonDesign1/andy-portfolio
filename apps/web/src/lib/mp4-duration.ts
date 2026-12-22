/**
 * How long an MP4 clip plays, read from its boxes without decoding. Handles
 * both layouts browsers record: one sample table in `moov`, and fragments
 * (`moof`), which is what Safari on iPhone sends. Returns undefined when the
 * file has no samples it can count; a box that runs past the end throws, like
 * any other read outside the file.
 */

/** The shortest a sample can play: one AAC frame (1,024 samples) at 48 kHz. */
const MIN_SAMPLE_SECONDS = 1024 / 48_000;

interface Box {
  end: number;
  start: number;
  type: string;
}

/** The boxes directly inside `start`..`end`. */
const boxesIn = (audio: Buffer, start: number, end: number): Box[] => {
  const boxes: Box[] = [];
  let at = start;

  while (at + 8 <= end) {
    const type = audio.toString("latin1", at + 4, at + 8);
    let size = audio.readUInt32BE(at);
    let header = 8;

    if (size === 1) {
      size = Number(audio.readBigUInt64BE(at + 8));
      header = 16;
    } else if (size === 0) {
      // The last box may leave its size out: it runs to the end.
      size = end - at;
    }

    if (size < header) {
      break;
    }

    boxes.push({ end: Math.min(at + size, end), start: at + header, type });
    at += size;
  }

  return boxes;
};

/** Boxes found by following `path` down from `start`..`end`. */
const boxesAt = (
  audio: Buffer,
  { end, start }: Pick<Box, "end" | "start">,
  [type, ...rest]: string[]
): Box[] => {
  const found = boxesIn(audio, start, end).filter((box) => box.type === type);

  return rest.length === 0
    ? found
    : found.flatMap((box) => boxesAt(audio, box, rest));
};

interface Track {
  defaultDuration: number;
  samples: number;
  ticks: number;
  timescale: number;
}

const readTrack = (audio: Buffer, trak: Box): [number, Track] | undefined => {
  const [header] = boxesAt(audio, trak, ["tkhd"]);
  const [media] = boxesAt(audio, trak, ["mdia", "mdhd"]);

  if (!(header && media)) {
    return undefined;
  }

  // Version 1 stores the two dates before these fields in 8 bytes, not 4.
  const id = audio.readUInt32BE(
    header.start + (audio[header.start] === 1 ? 20 : 12)
  );

  const timescale = audio.readUInt32BE(
    media.start + (audio[media.start] === 1 ? 20 : 12)
  );

  let samples = 0;
  let ticks = 0;

  for (const table of boxesAt(audio, trak, ["mdia", "minf", "stbl", "stts"])) {
    const entries = audio.readUInt32BE(table.start + 4);

    for (let i = 0; i < entries; i += 1) {
      const count = audio.readUInt32BE(table.start + 8 + i * 8);
      samples += count;
      ticks += count * audio.readUInt32BE(table.start + 12 + i * 8);
    }
  }

  return [id, { defaultDuration: 0, samples, ticks, timescale }];
};

/** Optional fields in a `tfhd` before its default sample duration: [flag, bytes]. */
const FRAGMENT_FIELDS = [
  [0x01, 8],
  [0x02, 4],
] as const;

/** Optional fields in a `trun` before its samples, then in each sample. */
const RUN_FIELDS = [0x01, 0x04];
const SAMPLE_FIELDS = [0x1_00, 0x2_00, 0x4_00, 0x8_00];

const DURATION_FLAG = 0x08;
const SAMPLE_DURATION_FLAG = 0x1_00;

const has = (flags: number, flag: number) => Math.floor(flags / flag) % 2 === 1;

const flagsOf = (audio: Buffer, box: Box) => audio.readUIntBE(box.start + 1, 3);

/** Adds one fragment's samples to the track it belongs to. */
const addFragment = (
  audio: Buffer,
  fragment: Box,
  tracks: Map<number, Track>
) => {
  const [header] = boxesAt(audio, fragment, ["tfhd"]);

  const track = header && tracks.get(audio.readUInt32BE(header.start + 4));

  if (!(header && track)) {
    return;
  }

  const headerFlags = flagsOf(audio, header);
  let { defaultDuration } = track;

  if (has(headerFlags, DURATION_FLAG)) {
    let at = header.start + 8;

    for (const [flag, bytes] of FRAGMENT_FIELDS) {
      at += has(headerFlags, flag) ? bytes : 0;
    }

    defaultDuration = audio.readUInt32BE(at);
  }

  for (const run of boxesAt(audio, fragment, ["trun"])) {
    const flags = flagsOf(audio, run);
    const count = audio.readUInt32BE(run.start + 4);
    track.samples += count;

    if (has(flags, SAMPLE_DURATION_FLAG)) {
      const first =
        run.start + 8 + 4 * RUN_FIELDS.filter((f) => has(flags, f)).length;

      const size = 4 * SAMPLE_FIELDS.filter((f) => has(flags, f)).length;

      for (let i = 0; i < count; i += 1) {
        track.ticks += audio.readUInt32BE(first + i * size);
      }
    } else {
      track.ticks += count * defaultDuration;
    }
  }
};

export const mp4Seconds = (audio: Buffer): number | undefined => {
  const file = { end: audio.length, start: 0 };

  const tracks = new Map(
    boxesAt(audio, file, ["moov", "trak"]).flatMap((trak) => {
      const track = readTrack(audio, trak);

      return track ? [track] : [];
    })
  );

  for (const defaults of boxesAt(audio, file, ["moov", "mvex", "trex"])) {
    const track = tracks.get(audio.readUInt32BE(defaults.start + 4));

    if (track) {
      track.defaultDuration = audio.readUInt32BE(defaults.start + 12);
    }
  }

  for (const fragment of boxesAt(audio, file, ["moof", "traf"])) {
    addFragment(audio, fragment, tracks);
  }

  let longest = 0;

  for (const { samples, ticks, timescale } of tracks.values()) {
    // The sample count is a second opinion, so a file that claims tiny
    // durations can't pass a long clip off as a short one.
    longest = Math.max(
      longest,
      timescale > 0 ? ticks / timescale : 0,
      samples * MIN_SAMPLE_SECONDS
    );
  }

  return longest > 0 ? longest : undefined;
};
