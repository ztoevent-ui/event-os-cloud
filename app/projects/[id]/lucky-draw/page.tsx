'use client';

import React, { use, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import LuckyDrawEngine from '@/app/apps/lucky-draw/LuckyDrawEngine';

export default function ProjectLuckyDrawPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const [project, setProject] = useState<{ name?: string; venue?: string | null } | null>(null);
    const [ready, setReady] = useState(false);

    useEffect(() => {
        let cancelled = false;
        supabase
            .from('projects')
            .select('name, venue')
            .eq('id', id)
            .maybeSingle()
            .then(({ data }) => {
                if (!cancelled) {
                    setProject(data || null);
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
                <p className="text-xs font-bold tracking-widest uppercase">Loading Event Lucky Draw...</p>
            </div>
        );
    }

    return (
        <LuckyDrawEngine
            scope={id}
            projectName={project?.name}
            projectVenue={project?.venue}
            backHref={`/projects/${id}`}
        />
    );
}
