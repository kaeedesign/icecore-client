// Files Vite gives a URL for (import file from '...?url').
declare module '*?url' {
  const url: string;
  export default url;
}
