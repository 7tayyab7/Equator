// Size charts stored in Shopify: each chart is an "equator_size_chart"
// metaobject (a name and its images, in order), and a product lists the charts
// it uses in its equator_redesign.size_charts metafield.
export type SizeChartImage={url:string;width:number;height:number;altText:string|null};
export type SizeChart={id:string;name:string;images:SizeChartImage[]};

export const sizeChartsField=`sizeChartsMetafield:metafield(namespace:"equator_redesign",key:"size_charts"){references(first:5){nodes{...on Metaobject{id name:field(key:"name"){value} images:field(key:"images"){references(first:10){nodes{...on MediaImage{image{url width height altText}}}}}}}}}`;

type RawImage={image?:SizeChartImage|null}|null;
type RawChart={id?:string;name?:{value?:string|null}|null;images?:{references?:{nodes?:RawImage[]|null}|null}|null}|null;
export type RawSizeChartsMetafield={references?:{nodes?:RawChart[]|null}|null}|null|undefined;

// Keep only charts that have at least one usable image, in the order the
// product lists them, and drop anything malformed rather than failing the page.
export function readSizeCharts(metafield:RawSizeChartsMetafield):SizeChart[]{
 const charts:SizeChart[]=[];
 for(const node of metafield?.references?.nodes||[]){
  if(!node?.id)continue;
  const images=(node.images?.references?.nodes||[]).map(value=>value?.image).filter((image):image is SizeChartImage=>Boolean(image?.url&&image.width>0&&image.height>0));
  if(images.length)charts.push({id:node.id,name:node.name?.value?.trim()||'Size chart',images});
 }
 return charts;
}
