export default function Screen({ wallpaperMode, wallpaperColor, wallpaperImage }: { wallpaperMode: "color" | "image"; wallpaperColor: string; wallpaperImage: string }) {
    return (
        <div
            role="img"
            aria-label="Pixel art of a starry sky above a mountain lake"
            className="size-full bg-cover bg-center bg-no-repeat"
            style={wallpaperMode === "image" && wallpaperImage
                ? { backgroundImage: `url(${wallpaperImage})` }
                : wallpaperMode === "image"
                    ? { backgroundImage: "url('/new-tab-background.png')" }
                    : { backgroundColor: wallpaperColor }}
        />
    );
}
