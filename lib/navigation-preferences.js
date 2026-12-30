const key='beatfield-navigation-v1';
const groupNames=['management','training','campus','analysis'];
export function readNavigationPreferences(storage){
 try{
  const saved=JSON.parse(storage.getItem(key));
  return {menuOpen:saved?.menuOpen===true,groups:Object.fromEntries(groupNames.map(name=>[name,saved?.groups?.[name]===true]))};
 }catch{return {menuOpen:false,groups:{}};}
}
export function writeNavigationPreferences(storage,value){
 try{storage.setItem(key,JSON.stringify(value));}catch{/* Navigation still works when browser storage is unavailable. */}
}
