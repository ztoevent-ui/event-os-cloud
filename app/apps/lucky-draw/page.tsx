import LuckyDrawEngine from './LuckyDrawEngine';

export default function HomepageLuckyDrawPage() {
    return (
        <LuckyDrawEngine
            scope="home"
            projectName="ZTO Homepage Lucky Draw"
            backHref="/dashboard"
        />
    );
}
