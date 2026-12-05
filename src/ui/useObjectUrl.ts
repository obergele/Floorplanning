import { useEffect, useState } from 'react'

/** An object URL for a Blob, revoked when the Blob changes or the component unmounts. */
export function useObjectUrl(blob: Blob | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!blob || typeof URL.createObjectURL !== 'function') {
      // oxlint-disable-next-line react/set-state-in-effect -- the URL is an external resource whose lifetime must match this effect, so it cannot be derived during render
      setUrl(null)
      return
    }
    const created = URL.createObjectURL(blob)
    // oxlint-disable-next-line react/set-state-in-effect -- same as above
    setUrl(created)
    return () => URL.revokeObjectURL(created)
  }, [blob])
  return url
}
