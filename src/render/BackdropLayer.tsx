import type { Backdrop } from '../model/types'

export function BackdropLayer({
  backdrop,
  imageUrl,
}: {
  backdrop: Backdrop | undefined
  imageUrl: string | null
}) {
  if (!backdrop || !imageUrl || !backdrop.visible) return null
  const { offset, rotationDeg, mmPerPx } = backdrop
  return (
    <image
      data-testid="backdrop"
      className="backdrop"
      href={imageUrl}
      width={backdrop.widthPx}
      height={backdrop.heightPx}
      opacity={backdrop.opacity}
      preserveAspectRatio="none"
      transform={`translate(${offset.x} ${offset.y}) rotate(${rotationDeg}) scale(${mmPerPx})`}
    />
  )
}
