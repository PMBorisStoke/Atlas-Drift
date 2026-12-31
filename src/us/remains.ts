/** What is left of buildings in the ancient heart of Rome: the middles of outlines that OpenStreetMap marks as ruins,
 * in hundred-thousandths of a degree from 41.885 N, 12.48 E. The map source used here drops that mark and would raise houses on them. */
const ROME = "56,850 184,787 185,793 191,636 194,631 194,802 198,795 198,807 198,818 199,731 214,634 215,771 217,684 217,717 217,757 219,626 224,619 229,620 236,653 237,700 241,644 242,743 262,614 264,549 267,1066 276,691 281,761 289,757 290,590 293,735 296,744 298,816 299,796 300,731 300,738 302,617 305,563 308,609 314,559 317,575 319,590 322,773 324,720 325,763 327,558 329,801 331,579 336,780 339,674 345,789 346,679 348,514 348,769 352,739 354,650 357,532 363,695 363,704 368,734 369,642 370,510 372,591 373,672 375,516 377,748 381,572 383,698 393,682 394,561 396,716 403,668 412,728 417,666 417,685 424,527 424,978 428,704 432,515 432,664 434,973 443,683 446,398 451,396 462,945 466,411 467,972 478,781 481,435 530,951 532,924 532,1076 534,940 542,800 557,754 580,505 587,969 588,763 589,747 593,759 595,784 597,768 637,533 639,695 642,857 650,826 660,932 661,797 663,833 668,685 673,804 675,545 683,538 685,694 687,640 695,642 698,608 700,416 702,429 712,545 713,386 716,532 720,518 720,623 721,400 725,506 728,611 730,624 731,429 732,495 734,509 736,482 736,820 739,604 740,470 744,481 753,509 756,551 759,1391 765,491 772,404 773,409 778,407 784,491 790,395 791,432 791,438 791,591 794,394 795,430 796,599 849,477 851,381 855,376 860,403 860,702 864,393 868,399 872,692 890,497";
/** Piers of the Colosseum's lost southern ring, marked since 2026 by low blocks of travertine. */
const PIERS = "524,1095 520,1094 516,1092 512,1090 507,1089 502,1088 498,1086 494,1084 490,1082";
const grid = new Map<string, [number, number, boolean][]>();
for (const [s, pier] of [[ROME, false], [PIERS, true]] as const) for (const q of s.split(" ")) { const [a, b] = q.split(",").map(Number), k = `${a >> 4}/${b >> 4}`, l = grid.get(k); if (l) l.push([a, b, pier]); else grid.set(k, [[a, b, pier]]); }
/** Null where the building with this middle still stands, else whether it is one of those piers. */
export function remains(lat: number, lon: number): { pier: boolean } | null {
  const a = (lat - 41.885) * 1e5, b = (lon - 12.48) * 1e5; if (a < -20 || b < -20 || a > 1000 || b > 1500) return null;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [p, q, pier] of grid.get(`${(Math.floor(a) >> 4) + i}/${(Math.floor(b) >> 4) + j}`) ?? []) if (Math.hypot((p - a) * 1.11, (q - b) * 0.83) < 2) return { pier };
  return null;
}
