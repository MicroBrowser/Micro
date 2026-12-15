export default function Screen() {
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
                    <p className="mt-1 text-[13px]">Type a URL or search above to start browsing.</p>
                </div>
            </div>
        </div>
    );
}
