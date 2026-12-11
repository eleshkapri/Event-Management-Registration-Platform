import { useCountUp } from "../hooks/useMotion";

/**
 * Isolated leaf counter so 60fps metric animations never re-render parent page layouts.
 */
export default function CountUpNumber({ value }) {
  const animated = useCountUp(value);
  return <>{animated}</>;
}
