# Privacy

ICECORE Client has no ads and no analytics. This page lists every service it talks to, and what for.

## Needed to play

- **Microsoft, Xbox Live and Mojang**: signing in, skins and capes, checking that the account owns Minecraft, and downloading the game. The password is only typed on Microsoft's page.
- **Fabric, Forge, NeoForge and Legacy Fabric**: downloading mod loaders.
- **The ICECORE server (Cloudflare)**: checking for updates and reading news when the launcher starts.

## Game status, which you can turn off

- **Discord**: what you are playing, if Discord is running on your PC.
- **The ICECORE server**: while you play, the UUIDs of players around you are sent to look up their group tags and ICECORE badges. The time of your last request is kept, so that other ICECORE players see your badge.
- **Friends (ICECORE server)**: whether you are online and which version, world or server you play.

Turn all of this off with **Share game status** in the installer, or later in **Settings → General → Share my game status**.

## Only when you use them

- **Community and friends (ICECORE server)**: your Minecraft UUID and name, when you were last online, your groups, messages, posts, comments, votes, reports and pictures are stored. Texts and pictures are checked for sexual or graphic content by an AI model at Cloudflare before they are published.
- **Talking to the island (ICECORE server)**: what you say or write to it is sent to an AI model at Cloudflare to get an answer. The optional offline model is downloaded from Hugging Face.
- **Modrinth and CurseForge**: searching for and downloading mods.
- **GIPHY**: showing and searching GIFs.
- **mc-heads.net**: small pictures of your friends' faces in the tray menu. It receives their UUIDs.
- **LRCLIB**: lyrics. It receives the title and artist of the song that is playing.
- **Stripe**: payments for IceCore+, on Stripe's own page.

## On your computer

Sign-in data is stored encrypted. The ICECORE server never receives your Microsoft password or Minecraft access token.

Uninstalling ICECORE Client asks whether to delete everything it saved. To have your Community data deleted, [open an issue](https://github.com/kaeedesign/icecore-client/issues).
