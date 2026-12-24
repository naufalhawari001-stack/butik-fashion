// Shop order helpers shared by direct purchase and the multi-item bag.
// No order is submitted automatically; WhatsApp opens a customer-editable draft.
export function orderQuantity(value,stock){
  const n=Number(value);
  return Number.isInteger(n)&&n>=1&&n<=stock?n:0;
}
export function orderMessage(brand,items,formatMoney){
  const subtotal=items.reduce((sum,item)=>sum+item.quantity*item.price,0);
  return 'Halo '+brand+', saya ingin memesan:\n'+items.map(item=>item.quantity+' × '+item.name+' ('+item.size+') — '+formatMoney(item.quantity*item.price)).join('\n')+'\nSubtotal produk: '+formatMoney(subtotal)+'\nMohon konfirmasi stok dan ongkir. Terima kasih!';
}
export function orderLink(number,message){
  return /^[1-9]\d{7,14}$/.test(number)?'https://wa.me/'+number+'?text='+encodeURIComponent(message):'';
}
