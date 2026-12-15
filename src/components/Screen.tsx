type Props = {
    url: string;
    reloadKey: number;
};

export default function Screen({ url, reloadKey }: Props) {
    if (!url) {
        return (
            <div className="grid size-full place-items-center bg-zinc-900 text-zinc-500">
                <div className="flex flex-col items-center gap-5">
                    <img
                        src="/mordo-logo.png"
                        alt="Mordo"
                        className="size-24 rounded-2xl object-cover"
                    />
                    <div className="text-center">
                        <p className="text-[15px] font-medium text-zinc-300">Mordo</p>
                        <p className="mt-1 text-[13px]">Type a URL above to start browsing.</p>
                    </div>
                </div>
            </div>
        );
    }

    // shortcut: iframe host blocks framing via X-Frame-Options/CSP, swap for Tauri child webviews when real browsing is needed
    return (
        <iframe
            key={reloadKey}
            title="Browser content"
            src={url}
            className="size-full border-0 bg-white"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
        />
    );
}
