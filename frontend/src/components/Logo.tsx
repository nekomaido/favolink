export const Logo = ({ large = false }: { large?: boolean } = {}) => {
  return (
    <div className="flex items-center justify-center gap-2">
      <img src="/favolink.svg" alt="" width={large ? 32 : 24} height={large ? 32 : 24} />
      <h2 className={large ? 'text-2xl font-semibold tracking-tight' : 'text-xl font-semibold tracking-tight'}>
        Favolink
      </h2>
    </div>
  );
};
