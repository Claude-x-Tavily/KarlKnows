// Golden Gate tower in the fog. The art spills past its box (overflow visible), so the fog runs the full page width.
const BACK = "M-900 676V650C-800 596-640 596-560 636C-470 580-330 580-260 624C-190 560-120 540-70 572C-20 520 60 520 110 566C160 500 280 506 320 568C372 514 470 520 510 574C560 526 680 530 900 590V676Z";
const FRONT = "M-900 676V664C-760 620-560 624-440 656C-320 606-160 604-80 644C0 596 120 592 200 634C280 580 420 586 480 632C560 592 700 600 900 640V676Z";
const FAR = "M-900 676C-400 660 60 560 210 440C330 400 420 450 520 400C600 366 700 380 900 420V676Z";
const NEAR = "M-900 676C-300 660 100 530 290 524C430 520 520 480 900 500V676Z";
const LEFT = "translate(-1800) scale(-1 1)";
const RIGHT = "translate(1800) scale(-1 1)";

export default function Bridge({ className }) {
  return (
    <svg className={className} role="img" aria-label="Golden Gate Bridge tower rising out of the fog" viewBox="0 0 640 676" preserveAspectRatio="xMidYMax meet">
      <g fill="#7fa1b0"><path d={FAR} /><path d={FAR} transform={RIGHT} /></g>
      <g fill="#5d8395"><path d={NEAR} /><path d={NEAR} transform={RIGHT} /></g>
      <path d="M-60 560Q230 440 336 66M434 66Q480 330 900 552" fill="none" stroke="#8f2a17" strokeWidth="8" />
      <path d="M60 506V560M110 474V560M160 434V560M210 378V560M260 296V560M300 190V560M470 190V560M510 270V560M560 344V560M610 400V560" fill="none" stroke="#8f2a17" strokeWidth="3" />
      <rect x="-40" y="546" width="2700" height="18" fill="#8f2a17" />
      <path d="M326 30h32v646h-32zM412 30h32v646h-32zM326 58h118v32H326zM326 158h118v32H326zM326 278h118v32H326zM326 410h118v32H326z" fill="#c23b20" />
      <path d="M347 30h11v646h-11zM433 30h11v646h-11z" fill="#8f2a17" />
      <g fill="#dbe5ea"><path d={BACK} /><path d={BACK} transform={LEFT} /><path d={BACK} transform={RIGHT} /></g>
      <g fill="#f2f6f8"><path d={FRONT} /><path d={FRONT} transform={LEFT} /><path d={FRONT} transform={RIGHT} /></g>
    </svg>
  );
}
