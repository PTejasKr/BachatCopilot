import Image from "next/image";

export const brandMarkPath = "/bachatcopilot-mark.png";

export default function BrandMark() {
  return <Image className="brandmark" src={brandMarkPath} alt="" width={34} height={34} unoptimized/>;
}
