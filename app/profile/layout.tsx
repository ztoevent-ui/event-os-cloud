import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Corporate Company Profile | Zero To One Event (ZTO)',
    description:
        'From industrial mega-camps to smart digital events. Full-turnkey event infrastructure, government expo engineering, live broadcast production, and proprietary event software across Sarawak.',
    openGraph: {
        title: 'Zero To One Event (ZTO) — Corporate Company Profile',
        description:
            'Bintulu-based heavy event infrastructure, government expo engineering, AV/LED broadcast & ZTOEvent OS. 5,000+ pax turnaround camp capacity, 100% in-house fleet, CIDB & NIOSH SESP compliant.',
        url: 'https://ztoevent.com/profile',
        siteName: 'Zero To One Event',
        type: 'website',
        images: [
            {
                url: '/projects/sarawak-agrofest/lpnm-virtual-world.jpg',
                width: 1280,
                height: 960,
                alt: 'Zero To One Event — Sarawak Agrofest Air-Conditioned Marquee & Expo Engineering',
            },
        ],
    },
};

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
