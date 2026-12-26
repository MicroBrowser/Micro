// Stop waiting before a late response can merge bookmarks into a newer setup.
export async function withSetupDeadline<T>(request:Promise<T>,ms=25000):Promise<T> {
  let timer:ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([request,new Promise<never>((_,reject)=>{
      timer=setTimeout(()=>reject(new Error("Import took too long. Close the other browser and try again, or start fresh and import later.")),ms);
    })]);
  } finally {
    clearTimeout(timer);
  }
}
