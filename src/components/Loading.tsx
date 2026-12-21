interface LoadingProps {
  fullScreen?: boolean;
}

const Loading = ({ fullScreen = false }: LoadingProps) => {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 transition-opacity duration-200 ${
        fullScreen
          ? "fixed inset-0 z-50 bg-[#f6f7fb]/95 min-h-screen"
          : "w-full py-24 min-h-[50vh]"
      }`}
    >
      <div className="animate-spin w-8 h-8 border-3 border-blue-600/20 border-t-blue-600 rounded-full" />
      <span className="text-xs font-medium text-slate-500">
        Loading workspace
      </span>
    </div>
  );
};

export default Loading;