import type { SVGProps } from 'react';

const SvgLogo = (props: SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={20}
    height={20}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden="true"
    {...props}
  >
    <circle cx="12" cy="12" r="9.5" />
    <circle cx="8.5" cy="14.5" r="1.75" fill="currentColor" stroke="none" />
    <circle cx="12" cy="9.5" r="1.75" fill="currentColor" stroke="none" />
    <circle cx="15.75" cy="13.5" r="1.75" fill="currentColor" stroke="none" />
    <path d="M9.7 13.1 11.1 10.9M13.1 10.8l1.6 1.6" />
  </svg>
);

export default SvgLogo;
