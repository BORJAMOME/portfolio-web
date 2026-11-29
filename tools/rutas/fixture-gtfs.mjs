/* GTFS sintético mínimo para probar descargas e importación sin depender de la red. */
export function zip(files){
  const local=[],central=[];let offset=0;
  const crc=bytes=>{let n=0xffffffff;for(const b of bytes){n^=b;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);}return (n^0xffffffff)>>>0;};
  for(const [name,text] of Object.entries(files)){
    const data=Buffer.from(text),filename=Buffer.from(name),head=Buffer.alloc(30),dir=Buffer.alloc(46),sum=crc(data);
    head.writeUInt32LE(0x04034b50);head.writeUInt16LE(20,4);head.writeUInt32LE(sum,14);
    head.writeUInt32LE(data.length,18);head.writeUInt32LE(data.length,22);head.writeUInt16LE(filename.length,26);
    dir.writeUInt32LE(0x02014b50);dir.writeUInt16LE(20,4);dir.writeUInt16LE(20,6);dir.writeUInt32LE(sum,16);
    dir.writeUInt32LE(data.length,20);dir.writeUInt32LE(data.length,24);dir.writeUInt16LE(filename.length,28);dir.writeUInt32LE(offset,42);
    local.push(head,filename,data);central.push(dir,filename);offset+=head.length+filename.length+data.length;
  }
  const end=Buffer.alloc(22),directory=Buffer.concat(central);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);
  end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,directory,end]);
}
export const files={
  'agency.txt':'agency_id,agency_name,agency_url,agency_timezone\na,Prueba,https://example.test,Europe/Madrid\n',
  'stops.txt':'stop_id,stop_name,stop_lat,stop_lon,parent_station\nO,Origen,40,0,\nX,Paso,40,1,\nD,Destino,40,2,P\nP,Estacion,40,2,\n',
  'routes.txt':'route_id,agency_id,route_short_name,route_type\nr,a,AVE,2\n',
  'trips.txt':'route_id,service_id,trip_id,trip_short_name\nr,s,t,02075\n',
  'stop_times.txt':'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type\nt,08:00:00,08:00:00,O,1,0,1\nt,08:30:00,08:30:00,X,2,1,1\nt,09:00:00,09:00:00,D,3,1,0\n',
  'calendar_dates.txt':'service_id,date,exception_type\ns,20261128,1\n'
};
export const gtfsFixture=overrides=>zip({...files,...overrides});
