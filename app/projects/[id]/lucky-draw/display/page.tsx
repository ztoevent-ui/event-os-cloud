'use client';

import React, { use, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import LuckyDrawDisplay from '@/app/apps/lucky-draw/LuckyDrawDisplay';

export default function ProjectLuckyDrawDisplayPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const [projectName, setProjectName] = useState<string | undefined>(undefined);
    const [ready, setReady] = useState(false);

    useEffect(() => {
        let cancelled = false;
        supabase
            .from('projects')
            .select('name')
            .eq('id', id)
            .maybeSingle()
            .then(({ data }) => {
                if (!cancelled) {
                    setProjectName(data?.name || undefined);
                    setReady(true);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [id]);

    if (!ready) {
        return (
            <div className="fixed inset-0 z-50 bg-emerald-950 flex flex-col items-center justify-center text-amber-200 gap-3">
                <i className="fa-solid fa-circle-notch fa-spin text-3xl text-amber-400" />
                <p className="text-xs font-bold tracking-widest uppercase">Loading Stage Display...</p>
            </div>
        );
    }

    return <LuckyDrawDisplay scope={id} projectName={projectName} />;
}
