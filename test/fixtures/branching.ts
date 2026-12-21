// A corridor like a BRT line with two northern branches and a southern pair of ends, in one route_id.
export const branching=():Record<string,string>=>{
  const stops:Record<string,[string,number,number]>={
    us:['US 36 Station SB',39.906,-105.086],nw:['112th Ave & Newland St',39.8997,-105.069],
    fed:['112th Ave & Federal Blvd SB',39.8989,-105.0252],fedn:['W 112th Ave & Federal Blvd NB',39.8997,-105.0258],
    zu:['Zuni St NB',39.9,-105.015],wg:['Wagon Road SB',39.912,-104.995],wgn:['Wagon Road NB',39.9123,-104.9946],
    wm:['Westminster Station',39.823,-105.027],cc:['Clear Creek Station SB',39.804,-105.023],ccn:['Clear Creek Station NB',39.8042,-105.0232],
    hp:['Hampden Ave SB',39.6538,-105.0251],hpn:['Hampden Ave NB',39.6539,-105.0249],en:['Englewood Ave',39.6557,-104.9996],
    lt:['Littleton Station',39.611,-105.0158]
  }
  const pats:Record<string,string[]>={
    s0:['wm','cc','hp','lt'],s1:['lt','hpn','ccn','wm'],
    u0:['us','nw','fed','wm','cc','hp','en'],u1:['en','hpn','ccn','wm','fedn','nw','us'],
    w0:['wg','fed','wm','cc','hp','en'],w1:['en','hpn','ccn','wm','fedn','zu','wgn']
  }
  const trips:string[]=[],times:string[]=[]
  for(const [pat,seq] of Object.entries(pats)){
    const every=pat[0]==='s'?15:30
    // The two northern branches alternate, and the southern pattern runs between them. Every stop of a trip
    // shares its departure time so the gaps at each station are exact.
    for(let m=6*60+({s:7,u:0,w:15} as Record<string,number>)[pat[0]];m<20*60;m+=every){
      const id=pat+'-'+m;trips.push(`F,WKD,${id},${pat[1]}`)
      seq.forEach((stop,k)=>{const t=m;times.push(`${id},${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}:00,${stop},${k+1}`)})
    }
  }
  return {
    'routes.txt':'route_id,route_short_name,route_long_name,route_type\nF,FBRT,Federal BRT,3\n',
    'trips.txt':'route_id,service_id,trip_id,direction_id\n'+trips.join('\n')+'\n',
    'stop_times.txt':'trip_id,departure_time,stop_id,stop_sequence\n'+times.join('\n')+'\n',
    'stops.txt':'stop_id,stop_name,stop_lat,stop_lon\n'+Object.entries(stops).map(([id,[n,la,lo]])=>`${id},${n},${la},${lo}`).join('\n')+'\n',
    'calendar.txt':'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday\nWKD,1,1,1,1,1,0,0\n'
  }
}
