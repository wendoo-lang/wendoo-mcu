import { kBoardHeight, kBoardWidth } from "../microbit-board/board-geometry";

/** Sizes of what stands around the boards in the view of all, in CSS pixels. */
export const kFrameMeasures = {
  /** The page's heading, and the space under it. */
  heading: 44,
  headingGap: 16,
  /** The frame of a brain: its line, the space inside it, and the row with the brain's name. */
  border: 2,
  paddingTop: 8,
  padding: 14,
  nameRow: 52,
  /** The cell of a micro:bit: the row over its board, and the space beside and under the board. */
  labelRow: 44,
  cellPadding: 14,
  cellPaddingBottom: 16,
  /** Between the cells of a frame. */
  cellGap: 14,
  /** The button that adds a micro:bit, where it is a row under the boards. */
  addRow: 48,
} as const;

/** The same for a phone, whose frames have no button under the boards. The only cell of a frame has no label row. */
export const kPhoneFrameMeasures = {
  ...kFrameMeasures,
  paddingTop: 4,
  padding: 10,
  cellPadding: 6,
  cellPaddingBottom: 12,
  onlyCellPaddingTop: 14,
  cellGap: 8,
} as const;

/** The smallest width of a board that shows its controls well enough to use them. The page scrolls before a board gets smaller. */
const kSmallestBoard = 190;

/** The same on an upright tablet, whose width then holds three boards beside each other in two frames. */
export const kSmallestUprightBoard = 180;

/** The largest width of a board, which fills a frame of 480 px. */
const kLargestBoard = 420;

/** From this width on the page has more space at its edges and between its frames. */
const kWidePage = 1100;

/** The size of the element that the page is drawn in, in CSS pixels. */
export interface PageArea {
  readonly width: number;
  readonly height: number;
}

/** The place of a brain's frame. */
export interface FramePlace {
  /** How many micro:bits stand side by side in it. */
  readonly columns: number;
  readonly width: number;
  /** Undefined for a frame that is as high as what it holds. */
  readonly height: number | undefined;
  /** The width of every board in it. */
  readonly boardWidth: number;
  /** Whether it begins a new line under the frames before it. */
  readonly startsLine: boolean;
}

/** How the view of all stands in its area, in CSS pixels. */
export interface BoardsLayout {
  /** The space at the edges of the page. */
  readonly padding: { readonly top: number; readonly side: number; readonly bottom: number };
  /** Between two frames, and between two lines of them. */
  readonly gap: number;
  /** The place of each brain's frame, in the order of the brains. */
  readonly frames: readonly FramePlace[];
}

type FrameShape = Omit<FramePlace, "startsLine" | "height"> & { readonly height: number };

/** Frames that stand side by side, or lines of them one under another, with the space that they take. */
interface Arrangement {
  readonly width: number;
  readonly height: number;
  readonly frames: readonly FramePlace[];
}

/** What a frame of one column is wider than its board. */
const kAroundBoard = 2 * (kFrameMeasures.border + kFrameMeasures.padding + kFrameMeasures.cellPadding);

/** The frame of `count` micro:bits in `columns`. The button that adds one takes the free place of the last row, or a row. */
function frameShape(count: number, columns: number, boardWidth: number): FrameShape {
  const m = kFrameMeasures;
  const rows = Math.ceil(count / columns);
  const cellWidth = boardWidth + 2 * m.cellPadding;
  const cellHeight = m.labelRow + Math.ceil((boardWidth * kBoardHeight) / kBoardWidth) + m.cellPaddingBottom;
  const addHeight = count % columns === 0 ? m.cellGap + m.addRow : 0;
  return {
    columns,
    boardWidth,
    width: columns * cellWidth + (columns - 1) * m.cellGap + 2 * (m.padding + m.border),
    height:
      2 * m.border + m.paddingTop + m.nameRow + rows * cellHeight + (rows - 1) * m.cellGap + addHeight + m.padding,
  };
}

/** The shapes worth taking for a frame of `count` micro:bits, from the narrowest on, each lower than the one before it. */
function frameShapes(count: number, boardWidth: number): readonly FrameShape[] {
  const shapes = [frameShape(count, 1, boardWidth)];
  for (let columns = 2; columns <= count; columns++) {
    const shape = frameShape(count, columns, boardWidth);
    if (shape.height < shapes[shapes.length - 1]!.height) {
      shapes.push(shape);
    }
  }
  return shapes;
}

/**
 * Frames side by side in a line as low as `width` allows, each no wider than that
 * takes. Undefined where they do not fit beside each other. One alone always does.
 */
function lineOf(shapesOfFrames: readonly (readonly FrameShape[])[], width: number, gap: number) {
  const chosen = shapesOfFrames.map(() => 0);
  const shapeOf = (frame: number) => shapesOfFrames[frame]![chosen[frame]!]!;
  let taken = shapesOfFrames.reduce((sum, [narrowest]) => sum + narrowest!.width, gap * (chosen.length - 1));
  if (taken > width && chosen.length > 1) {
    return undefined;
  }
  for (;;) {
    const heights = chosen.map((_, frame) => shapeOf(frame).height);
    const height = Math.max(...heights);
    const tallest = heights.indexOf(height);
    const wider = shapesOfFrames[tallest]![chosen[tallest]! + 1];
    const widened = wider ? taken + wider.width - shapeOf(tallest).width : Number.POSITIVE_INFINITY;
    if (widened > width) {
      const shapes = shapesOfFrames.map((ofFrame) => ofFrame.find((shape) => shape.height <= height)!);
      return { height, width: shapes.reduce((sum, shape) => sum + shape.width, gap * (shapes.length - 1)), shapes };
    }
    taken = widened;
    chosen[tallest]!++;
  }
}

/** The frames in as many lines as make them the lowest in all, and of those the ones whose widest line is the narrowest. */
function arrange(counts: readonly number[], boardWidth: number, width: number, gap: number): Arrangement {
  const shapes = counts.map((count) => frameShapes(count, boardWidth));
  /** The best arrangement of the first frames, by their number. */
  const best: Arrangement[] = [{ width: 0, height: 0, frames: [] }];
  for (let end = 1; end <= counts.length; end++) {
    let lowest: Arrangement | undefined;
    for (let start = end - 1; start >= 0; start--) {
      const line = lineOf(shapes.slice(start, end), width, gap);
      if (!line) {
        break;
      }
      const above = best[start]!;
      const height = above.height + (start > 0 ? gap : 0) + line.height;
      const widest = Math.max(above.width, line.width);
      if (!lowest || height < lowest.height || (height === lowest.height && widest < lowest.width)) {
        const frames = line.shapes.map((shape, i) => ({ ...shape, startsLine: i === 0 && start > 0 }));
        lowest = { width: widest, height, frames: [...above.frames, ...frames] };
      }
    }
    best.push(lowest!);
  }
  return best[counts.length]!;
}

/**
 * How the view of all stands in `area` on a screen larger than a phone's, for brains
 * with `counts` micro:bits, one or more each. All boards have one width: the largest with which every frame fits
 * into the area, or `smallestBoard`, with which the page scrolls.
 */
export function layOutBoards(
  area: PageArea,
  counts: readonly number[],
  smallestBoard: number = kSmallestBoard
): BoardsLayout {
  const isWide = area.width >= kWidePage;
  const padding = isWide ? { top: 16, side: 32, bottom: 24 } : { top: 14, side: 20, bottom: 20 };
  const gap = isWide ? 24 : 16;
  const width = area.width - 2 * padding.side;
  const height = area.height - padding.top - padding.bottom - kFrameMeasures.heading - kFrameMeasures.headingGap;
  const widest = Math.max(0, Math.min(kLargestBoard, width - kAroundBoard));
  let boardWidth = Math.min(smallestBoard, widest);
  let arrangement = arrange(counts, boardWidth, width, gap);
  if (arrangement.height <= height) {
    // Every width up to `boardWidth` fits, and none from `tooWide` on.
    let tooWide = widest + 1;
    while (tooWide - boardWidth > 1) {
      const tried = Math.floor((boardWidth + tooWide) / 2);
      const triedArrangement = arrange(counts, tried, width, gap);
      if (triedArrangement.height <= height) {
        boardWidth = tried;
        arrangement = triedArrangement;
      } else {
        tooWide = tried;
      }
    }
  }
  return { padding, gap, frames: arrangement.frames };
}

/** The width of a board, beside others, from which on a phone's frame has room for one more. */
const kRoomyPhoneBoard = 190;

/** The largest width of the only board of a frame on a phone held upright, and what it takes of the room beside it. */
const kLargestPhoneBoard = 340;
const kPhoneBoardShare = 0.84;

/** From this width on a phone held sideways has room for two frames abreast. An open documentation panel can take it. */
const kRoomForTwoFrames = 600;

/** The widest frame of a single board on a phone held sideways. */
const kWidestPhoneFrame = 480;

/**
 * How the view of all stands in `area` on a phone, for brains with `counts`
 * micro:bits, one or more each. Held upright, the frames stand below each other, with
 * a single board large and several two abreast. Held sideways, as `isSideways` says,
 * two frames stand abreast where they fit, their boards no higher than fits.
 */
export function layOutPhoneBoards(area: PageArea, counts: readonly number[], isSideways: boolean): BoardsLayout {
  const m = kPhoneFrameMeasures;
  const padding = isSideways ? { top: 10, side: 12, bottom: 14 } : { top: 8, side: 12, bottom: 66 };
  const gap = 12;
  const perLine = isSideways && counts.length > 1 && area.width >= kRoomForTwoFrames ? 2 : 1;
  const widest = (area.width - 2 * padding.side - (perLine - 1) * gap) / perLine;
  const around = 2 * (m.border + m.padding);
  const heightOfCell = area.height - padding.top - padding.bottom - 2 * m.border - m.paddingTop - m.nameRow - m.padding;
  const frames = counts.map((count, i): FramePlace => {
    const isOnly = count === 1;
    const width = Math.floor(isSideways && isOnly ? Math.min(widest, kWidestPhoneFrame) : widest);
    const inner = width - around;
    const fitting = Math.floor((inner + m.cellGap) / (kRoomyPhoneBoard + 2 * m.cellPadding + m.cellGap));
    const columns = isOnly ? 1 : Math.max(2, Math.min(count, fitting));
    const room = (inner - (columns - 1) * m.cellGap) / columns - 2 * m.cellPadding;
    const aboveBoard = isOnly ? m.onlyCellPaddingTop : m.labelRow;
    let most = isOnly ? Math.min(kLargestPhoneBoard, room * kPhoneBoardShare) : room;
    if (isSideways) {
      most = Math.min(room, ((heightOfCell - aboveBoard - m.cellPaddingBottom) * kBoardWidth) / kBoardHeight);
    }
    return {
      columns,
      width,
      height: undefined,
      boardWidth: Math.floor(Math.max(most, Math.min(room, kSmallestBoard))),
      startsLine: i > 0 && i % perLine === 0,
    };
  });
  return { padding, gap, frames };
}
