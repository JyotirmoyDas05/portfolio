type SvgProps = React.ComponentProps<"svg">;

type GlassIconFrameProps = SvgProps & {
  idPrefix: string;
  originLayer: React.ReactNode;
  glassLayer: React.ReactNode;
  highlightLayer: React.ReactNode;
  originBounds: [number, number, number, number];
  glassBounds: [number, number, number, number];
};

// Nucleo-style 4-layer glass SVG renderer
function GlassIconFrame({
  idPrefix,
  originLayer,
  glassLayer,
  highlightLayer,
  originBounds: [ox1, oy1, ox2, oy2],
  glassBounds: [gx1, gy1, gx2, gy2],
  ...props
}: GlassIconFrameProps) {
  const originGradId = `${idPrefix}-origin`;
  const glassGradId = `${idPrefix}-glass`;
  const lightGradId = `${idPrefix}-light`;
  const filterId = `${idPrefix}-blur`;
  const clipId = `${idPrefix}-clip`;
  const maskId = `${idPrefix}-mask`;

  return (
    <svg
      width="24px"
      height="24px"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...props}
    >
      <g fill="none">
        <g
          fill={`url(#${originGradId})`}
          data-glass="origin"
          mask={`url(#${maskId})`}
        >
          {originLayer}
        </g>

        <g
          fill={`url(#${originGradId})`}
          data-glass="clone"
          filter={`url(#${filterId})`}
          clipPath={`url(#${clipId})`}
        >
          {originLayer}
        </g>

        <g fill={`url(#${glassGradId})`} data-glass="blur">
          {glassLayer}
        </g>

        <g stroke={`url(#${lightGradId})`} fill="none">
          {highlightLayer}
        </g>

        <defs>
          <linearGradient
            id={originGradId}
            x1={ox1}
            y1={oy1}
            x2={ox2}
            y2={oy2}
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#575757" data-glass-11="on" />
            <stop offset="1" stopColor="#151515" data-glass-12="on" />
          </linearGradient>

          <linearGradient
            id={glassGradId}
            x1={gx1}
            y1={gy1}
            x2={gx2}
            y2={gy2}
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#E3E3E5" stopOpacity="0.6" data-glass-21="on" />
            <stop
              offset="1"
              stopColor="#BBBBC0"
              stopOpacity="0.6"
              data-glass-22="on"
            />
          </linearGradient>

          <linearGradient
            id={lightGradId}
            x1="0.5"
            y1="0"
            x2="0.5"
            y2="0.65"
            gradientUnits="objectBoundingBox"
          >
            <stop stopColor="#FFFFFF" stopOpacity="1" data-glass-light="on" />
            <stop
              offset="1"
              stopColor="#FFFFFF"
              stopOpacity="0"
              data-glass-light="on"
            />
          </linearGradient>

          <filter
            id={filterId}
            x="-100%"
            y="-100%"
            width="400%"
            height="400%"
            filterUnits="objectBoundingBox"
            primitiveUnits="userSpaceOnUse"
          >
            <feGaussianBlur
              stdDeviation="2"
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              in="SourceGraphic"
              edgeMode="none"
              result="blur"
            />
          </filter>

          <clipPath id={clipId}>{glassLayer}</clipPath>

          <mask id={maskId}>
            <rect width="100%" height="100%" fill="#FFF" />
            <g fill="#000">{glassLayer}</g>
          </mask>
        </defs>
      </g>
    </svg>
  );
}

const DIALOG_GLASS_PATH =
  "M6.5 5.5H17.5C19.9853 5.5 22 7.51472 22 10V16.5C22 18.9853 19.9853 21 17.5 21H6.5C4.01472 21 2 18.9853 2 16.5V10C2 7.51472 4.01472 5.5 6.5 5.5ZM6.625 14.25C5.72754 14.25 5 14.9775 5 15.875C5 16.7725 5.72754 17.5 6.625 17.5H9.375C10.2725 17.5 11 16.7725 11 15.875C11 14.9775 10.2725 14.25 9.375 14.25H6.625ZM14.625 14.25C13.7275 14.25 13 14.9775 13 15.875C13 16.7725 13.7275 17.5 14.625 17.5H17.375C18.2725 17.5 19 16.7725 19 15.875C19 14.9775 18.2725 14.25 17.375 14.25H14.625Z";

const MENU_GLASS_PATH =
  "M7.5 5.5H16.5C18.9853 5.5 21 7.51472 21 10V17.5C21 19.9853 18.9853 22 16.5 22H7.5C5.01472 22 3 19.9853 3 17.5V10C3 7.51472 5.01472 5.5 7.5 5.5ZM7.5 9.5C6.94772 9.5 6.5 9.94772 6.5 10.5C6.5 11.0523 6.94772 11.5 7.5 11.5H16.5C17.0523 11.5 17.5 11.0523 17.5 10.5C17.5 9.94772 17.0523 9.5 16.5 9.5H7.5ZM7.5 13.25C6.94772 13.25 6.5 13.6977 6.5 14.25C6.5 14.8023 6.94772 15.25 7.5 15.25H14C14.5523 15.25 15 14.8023 15 14.25C15 13.6977 14.5523 13.25 14 13.25H7.5ZM7.5 17C6.94772 17 6.5 17.4477 6.5 18C6.5 18.5523 6.94772 19 7.5 19H15.5C16.0523 19 16.5 18.5523 16.5 18C16.5 17.4477 16.0523 17 15.5 17H7.5Z";

const COMBOBOX_GLASS_PATH =
  "M6 3H18C20.4853 3 22.5 5.01472 22.5 7.5C22.5 9.98528 20.4853 12 18 12H6C3.51472 12 1.5 9.98528 1.5 7.5C1.5 5.01472 3.51472 3 6 3ZM16.1 6.65L17.75 8.85L19.4 6.65H16.1Z";

const CHECKBOX_GLASS_PATH =
  "M8.14 11.26L10.6 13.72L19.21 4.31A1.9 1.9 0 0 1 21.99 6.89L12 17.75A1.95 1.95 0 0 1 9.2 17.75L5.46 13.94A1.9 1.9 0 0 1 8.14 11.26Z";

export function CollapsingTocGlassIcon(props: SvgProps) {
  return (
    <GlassIconFrame
      {...props}
      idPrefix="glass-collapsing-toc"
      originBounds={[14, 3.5, 14, 20.5]}
      glassBounds={[9.5, 8, 9.5, 16]}
      originLayer={
        <>
          <rect x="9" y="3.5" width="13" height="3.5" rx="1.75" />
          <rect x="6" y="10.25" width="16" height="3.5" rx="1.75" />
          <rect x="11" y="17" width="11" height="3.5" rx="1.75" />
        </>
      }
      glassLayer={<rect x="2" y="8" width="15" height="8" rx="4" />}
      highlightLayer={
        <rect
          x="2.375"
          y="8.375"
          width="14.25"
          height="7.25"
          rx="3.625"
          strokeWidth="0.75"
        />
      }
    />
  );
}

export function LiquidGlassSliderIcon(props: SvgProps) {
  return (
    <GlassIconFrame
      {...props}
      idPrefix="glass-lg-slider"
      originBounds={[12, 5, 12, 19]}
      glassBounds={[12, 2.5, 12, 21.5]}
      originLayer={
        <>
          <rect x="2" y="5" width="20" height="4" rx="2" />
          <rect x="2" y="15" width="20" height="4" rx="2" />
        </>
      }
      glassLayer={
        <>
          <circle cx="16.5" cy="7" r="4.5" />
          <circle cx="7.5" cy="17" r="4.5" />
        </>
      }
      highlightLayer={
        <>
          <circle cx="16.5" cy="7" r="4.125" strokeWidth="0.75" />
          <circle cx="7.5" cy="17" r="4.125" strokeWidth="0.75" />
        </>
      }
    />
  );
}

export function LiquidGlassButtonIcon(props: SvgProps) {
  return (
    <GlassIconFrame
      {...props}
      idPrefix="glass-lg-button"
      originBounds={[14, 4.5, 14, 14.5]}
      glassBounds={[10, 9.5, 10, 19.5]}
      originLayer={<rect x="5" y="4.5" width="18" height="10" rx="5" />}
      glassLayer={<rect x="1" y="9.5" width="18" height="10" rx="5" />}
      highlightLayer={
        <rect
          x="1.375"
          y="9.875"
          width="17.25"
          height="9.25"
          rx="4.625"
          strokeWidth="0.75"
        />
      }
    />
  );
}

export function LiquidGlassDialogIcon(props: SvgProps) {
  return (
    <GlassIconFrame
      {...props}
      idPrefix="glass-lg-dialog"
      originBounds={[12, 2, 12, 18]}
      glassBounds={[12, 5.5, 12, 21]}
      originLayer={
        <>
          <rect x="5" y="2" width="14" height="8" rx="3" />
          <rect x="5" y="14.25" width="6" height="3.25" rx="1.625" />
          <rect x="13" y="14.25" width="6" height="3.25" rx="1.625" />
        </>
      }
      glassLayer={
        <path d={DIALOG_GLASS_PATH} fillRule="evenodd" clipRule="evenodd" />
      }
      highlightLayer={
        <rect
          x="2.375"
          y="5.875"
          width="19.25"
          height="14.75"
          rx="4.125"
          strokeWidth="0.75"
        />
      }
    />
  );
}

export function LiquidGlassMenuIcon(props: SvgProps) {
  return (
    <GlassIconFrame
      {...props}
      idPrefix="glass-lg-menu"
      originBounds={[12, 2, 12, 19]}
      glassBounds={[12, 5.5, 12, 22]}
      originLayer={
        <>
          <rect x="2.5" y="2" width="10" height="6" rx="3" />
          <rect x="6.5" y="9.5" width="11" height="2" rx="1" />
          <rect x="6.5" y="13.25" width="8.5" height="2" rx="1" />
          <rect x="6.5" y="17" width="10" height="2" rx="1" />
        </>
      }
      glassLayer={
        <path d={MENU_GLASS_PATH} fillRule="evenodd" clipRule="evenodd" />
      }
      highlightLayer={
        <rect
          x="3.375"
          y="5.875"
          width="17.25"
          height="15.75"
          rx="4.125"
          strokeWidth="0.75"
        />
      }
    />
  );
}

export function LiquidGlassComboboxIcon(props: SvgProps) {
  return (
    <GlassIconFrame
      {...props}
      idPrefix="glass-lg-combobox"
      originBounds={[12, 6, 12, 21.5]}
      glassBounds={[12, 3, 12, 12]}
      originLayer={
        <>
          <rect x="3.5" y="9" width="17" height="12.5" rx="4" />
          <path d="M16.1 6.65L17.75 8.85L19.4 6.65H16.1Z" />
        </>
      }
      glassLayer={
        <path d={COMBOBOX_GLASS_PATH} fillRule="evenodd" clipRule="evenodd" />
      }
      highlightLayer={
        <rect
          x="1.875"
          y="3.375"
          width="20.25"
          height="8.25"
          rx="4.125"
          strokeWidth="0.75"
        />
      }
    />
  );
}

export function LiquidGlassCheckboxIcon(props: SvgProps) {
  return (
    <GlassIconFrame
      {...props}
      idPrefix="glass-lg-checkbox"
      originBounds={[11, 4, 11, 22]}
      glassBounds={[13.7, 3.7, 13.7, 18.4]}
      originLayer={<rect x="2" y="4" width="18" height="18" rx="5" />}
      glassLayer={<path d={CHECKBOX_GLASS_PATH} />}
      highlightLayer={<path d={CHECKBOX_GLASS_PATH} strokeWidth="0.75" />}
    />
  );
}

export function LiquidGlassRadioIcon(props: SvgProps) {
  return (
    <GlassIconFrame
      {...props}
      idPrefix="glass-lg-radio"
      originBounds={[12, 1.5, 12, 22.5]}
      glassBounds={[12, 6.25, 12, 17.75]}
      originLayer={<circle cx="12" cy="12" r="10.5" />}
      glassLayer={<circle cx="12" cy="12" r="5.75" />}
      highlightLayer={<circle cx="12" cy="12" r="5.375" strokeWidth="0.75" />}
    />
  );
}

// Text Bounds: Figma corner handles (dark origin) + frosted glass selection frame
export function TextBoundsGlassIcon(props: SvgProps) {
  return (
    <GlassIconFrame
      {...props}
      idPrefix="glass-text-bounds"
      originBounds={[12, 2, 12, 22]}
      glassBounds={[12, 5, 12, 19]}
      originLayer={
        <>
          <rect x="2" y="2" width="5" height="5" rx="1.25" />
          <rect x="17" y="2" width="5" height="5" rx="1.25" />
          <rect x="2" y="17" width="5" height="5" rx="1.25" />
          <rect x="17" y="17" width="5" height="5" rx="1.25" />
        </>
      }
      glassLayer={<rect x="4.5" y="4.5" width="15" height="15" rx="3.5" />}
      highlightLayer={
        <rect
          x="4.875"
          y="4.875"
          width="14.25"
          height="14.25"
          rx="3.125"
          strokeWidth="0.75"
        />
      }
    />
  );
}

// Kinetic Keyword: dark text bar + overlapping frosted glass spark star
const SPARK_PATH =
  "M15.5 2.5C15.8 6.3 17.7 8.2 21.5 8.5C17.7 8.8 15.8 10.7 15.5 14.5C15.2 10.7 13.3 8.8 9.5 8.5C13.3 8.2 15.2 6.3 15.5 2.5Z";

export function KineticKeywordGlassIcon(props: SvgProps) {
  return (
    <GlassIconFrame
      {...props}
      idPrefix="glass-kinetic-keyword"
      originBounds={[9, 9, 9, 21]}
      glassBounds={[15.5, 2.5, 15.5, 14.5]}
      originLayer={
        <>
          <rect x="2" y="10" width="13" height="4.5" rx="2.25" />
          <rect x="2" y="16.5" width="17" height="4.5" rx="2.25" />
        </>
      }
      glassLayer={<path d={SPARK_PATH} />}
      highlightLayer={<path d={SPARK_PATH} strokeWidth="0.75" />}
    />
  );
}
