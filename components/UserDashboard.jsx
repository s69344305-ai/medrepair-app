import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, ScrollView, SafeAreaView, Image, ActivityIndicator } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';

const DEPARTMENTS = [
  'ตึกอายุรกรรม ชั้น 1', 'ตึกอายุรกรรม ชั้น 2', 'ตึกอายุรกรรม ชั้น 3',
  'ตึกศัลยกรรม', 'ห้องฉุกเฉิน (ER)', 'ห้องผ่าตัด (OR)',
  'แผนกผู้ป่วยนอก (OPD)', 'ห้องยา', 'ห้องปฏิบัติการ (Lab)', 'แผนกรังสี (X-Ray)',
];

export default function UserDashboard({ supabase, loggedInUser, handleLogout }) {
  const [userTab, setUserTab] = useState('news'); // 'news' | 'report' | 'my_repairs' | 'profile'
  const [repDepartment, setRepDepartment] = useState('');
  const [repEquipment, setRepEquipment] = useState('');
  const [repDescription, setRepDescription] = useState('');
  const [repImageUri, setRepImageUri] = useState(null);
  const [location, setLocation] = useState(null);
  const [isSubmittingRepair, setIsSubmittingRepair] = useState(false);
  
  const [myRepairs, setMyRepairs] = useState([]);
  const [newsList, setNewsList] = useState([]);
  const [myNotifications, setMyNotifications] = useState([]);
  const [isLoadingRepairs, setIsLoadingRepairs] = useState(false);

  // States สำหรับประเมินงาน
  const [ratingInput, setRatingInput] = useState({});
  const [feedbackInput, setFeedbackInput] = useState({});

  // States สำหรับโพรไฟล์
  const [editPhone, setEditPhone] = useState(loggedInUser?.phone || '');

  const fetchData = async () => {
    setIsLoadingRepairs(true);
    // ดึงข่าวสาร
    const { data: nData } = await supabase.from('news').select('*').order('created_at', { ascending: false });
    setNewsList(nData || []);

    if (loggedInUser) {
      // ดึงงานแจ้งซ่อม
      const { data: rData } = await supabase.from('repairs').select('*').eq('user_id', loggedInUser.id).order('created_at', { ascending: false });
      setMyRepairs(rData || []);
      // ดึงการแจ้งเตือน
      const { data: notifData } = await supabase.from('notifications').select('*').eq('user_id', loggedInUser.id).order('created_at', { ascending: false });
      setMyNotifications(notifData || []);
    }
    setIsLoadingRepairs(false);
  };

  useEffect(() => { fetchData(); }, [userTab]);

  const handlePickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') {
      alert('ต้องอนุญาตให้เข้าถึงรูปภาพก่อนครับ');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.5 });
    if (!result.canceled) { setRepImageUri(result.assets[0].uri); }
  };

  // ดึงพิกัด GPS
  const handleGetLocation = async () => {
    let { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') { alert('กรุณาอนุญาตให้เข้าถึงตำแหน่ง GPS'); return; }
    let loc = await Location.getCurrentPositionAsync({});
    setLocation({ lat: loc.coords.latitude, lng: loc.coords.longitude });
    alert('📍 บันทึกพิกัดตำแหน่งสำเร็จ!');
  };

  const uploadRepairImage = async (uri) => {
    const response = await fetch(uri);
    const blob = await response.blob();
    const fileExt = uri.split('.').pop().split('?')[0] || 'jpg';
    const fileName = `repair_${Date.now()}.${fileExt}`;
    const { error: uploadError } = await supabase.storage.from('repair-images').upload(fileName, blob, { contentType: `image/${fileExt}` });
    if (uploadError) throw uploadError;
    const { data } = supabase.storage.from('repair-images').getPublicUrl(fileName);
    return data.publicUrl;
  };

  const handleSubmitRepair = async () => {
    if (!repDepartment || !repEquipment) { alert('กรุณาเลือกแผนกและกรอกชื่ออุปกรณ์ให้ครบถ้วน'); return; }
    setIsSubmittingRepair(true);
    try {
      let imageUrl = null;
      if (repImageUri) { imageUrl = await uploadRepairImage(repImageUri); }

      const { error } = await supabase.from('repairs').insert([
        {
          user_id: loggedInUser.id,
          department: repDepartment,
          equipment_name: repEquipment,
          description: repDescription,
          image_url: imageUrl,
          latitude: location?.lat,
          longitude: location?.lng,
          status: 'รอดำเนินการ',
        },
      ]);

      if (error) throw error;
      alert('ส่งเรื่องแจ้งซ่อมสำเร็จแล้วครับ');
      setRepDepartment(''); setRepEquipment(''); setRepDescription(''); setRepImageUri(null); setLocation(null);
      setUserTab('my_repairs');
    } catch (error) { alert('เกิดข้อผิดพลาด: ' + error.message); } finally { setIsSubmittingRepair(false); }
  };

  const submitRating = async (repairId) => {
    const rate = ratingInput[repairId];
    if (!rate || rate < 1 || rate > 5) return alert('กรุณาให้คะแนน 1-5 ดาว');
    try {
      await supabase.from('repairs').update({ rating: parseInt(rate), feedback: feedbackInput[repairId] }).eq('id', repairId);
      alert('ขอบคุณสำหรับการประเมินครับ');
      fetchData();
    } catch (error) { alert('บันทึกประเมินล้มเหลว'); }
  };

  const updateProfile = async () => {
    try {
      await supabase.from('profiles').update({ phone: editPhone }).eq('id', loggedInUser.id);
      alert('อัปเดตข้อมูลส่วนตัวสำเร็จ');
    } catch (error) { alert('อัปเดตล้มเหลว'); }
  };

  const statusColor = (status) => {
    if (status === 'เสร็จแล้ว') return '#198754';
    if (status === 'กำลังซ่อม') return '#fd7e14';
    return '#6c757d'; 
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.dashboardHeader}>
        <View>
          <Text style={styles.dashboardHello}>สวัสดีครับ {loggedInUser?.first_name}</Text>
          <Text style={styles.dashboardSub}>ระบบแจ้งซ่อมอุปกรณ์</Text>
        </View>
        <TouchableOpacity onPress={handleLogout}>
          <Text style={styles.logoutText}>ออกจากระบบ</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity style={[styles.tabButton, userTab === 'news' && styles.tabButtonActive]} onPress={() => setUserTab('news')}>
          <Text style={[styles.tabText, userTab === 'news' && styles.tabTextActive]}>หน้าแรก</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabButton, userTab === 'report' && styles.tabButtonActive]} onPress={() => setUserTab('report')}>
          <Text style={[styles.tabText, userTab === 'report' && styles.tabTextActive]}>แจ้งซ่อม</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabButton, userTab === 'my_repairs' && styles.tabButtonActive]} onPress={() => setUserTab('my_repairs')}>
          <Text style={[styles.tabText, userTab === 'my_repairs' && styles.tabTextActive]}>งานของฉัน</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabButton, userTab === 'profile' && styles.tabButtonActive]} onPress={() => setUserTab('profile')}>
          <Text style={[styles.tabText, userTab === 'profile' && styles.tabTextActive]}>โปรไฟล์</Text>
        </TouchableOpacity>
      </View>

      {/* แท็บ: ข่าวสารและแจ้งเตือน */}
      {userTab === 'news' && (
        <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionTitle}>🔔 การแจ้งเตือนล่าสุด</Text>
          {myNotifications.length === 0 && <Text style={{ color: '#888' }}>ไม่มีการแจ้งเตือน</Text>}
          {myNotifications.slice(0, 5).map(n => (
            <View key={n.id} style={{ backgroundColor: '#e2f0fd', padding: 12, borderRadius: 8, marginBottom: 8 }}>
              <Text style={{ color: '#004085' }}>{n.message}</Text>
            </View>
          ))}

          <Text style={[styles.sectionTitle, { marginTop: 20 }]}>📰 ข่าวสารและประกาศ</Text>
          {newsList.map(n => (
            <View key={n.id} style={styles.card}>
              <Text style={{ fontSize: 16, fontWeight: 'bold' }}>{n.title}</Text>
              <Text style={{ color: '#444', marginTop: 8 }}>{n.content}</Text>
            </View>
          ))}
        </ScrollView>
      )}

      {/* แท็บ: แจ้งซ่อม */}
      {userTab === 'report' && (
        <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>แผนก / สถานที่</Text>
            <View style={styles.pickerContainer}>
              <Picker selectedValue={repDepartment} onValueChange={setRepDepartment} style={styles.picker}>
                <Picker.Item label="เลือกแผนก" value="" color="#999" />
                {DEPARTMENTS.map((dept) => (
                  <Picker.Item key={dept} label={dept} value={dept} />
                ))}
              </Picker>
            </View>

            <Text style={styles.sectionTitle}>ชื่ออุปกรณ์</Text>
            <TextInput style={styles.input} placeholder="เช่น เครื่องวัดความดัน, เตียงผู้ป่วย" value={repEquipment} onChangeText={setRepEquipment} />

            <Text style={styles.sectionTitle}>รายละเอียดอาการเสีย</Text>
            <TextInput style={[styles.input, { height: 100, textAlignVertical: 'top', paddingTop: 12 }]} placeholder="อธิบายอาการที่พบ" value={repDescription} onChangeText={setRepDescription} multiline />

            <TouchableOpacity style={styles.outlineButton} onPress={handleGetLocation}>
              <Text style={[styles.buttonText, { color: '#0d6efd' }]}>
                {location ? '📍 แนบพิกัดสำเร็จแล้ว' : '📍 แนบพิกัดตำแหน่ง (GPS)'}
              </Text>
            </TouchableOpacity>

            <Text style={styles.sectionTitle}>รูปภาพอุปกรณ์ (ถ้ามี)</Text>
            <TouchableOpacity style={styles.imagePickerButton} onPress={handlePickImage}>
              <Text style={styles.imagePickerText}>
                {repImageUri ? 'เปลี่ยนรูปภาพ' : 'เลือกรูปภาพ'}
              </Text>
            </TouchableOpacity>
            {repImageUri && (
              <Image source={{ uri: repImageUri }} style={styles.previewImage} />
            )}

            <TouchableOpacity style={styles.primaryButton} onPress={handleSubmitRepair} disabled={isSubmittingRepair}>
              {isSubmittingRepair ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={styles.buttonText}>ส่งเรื่องแจ้งซ่อม</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {/* แท็บ: รายการของฉัน */}
      {userTab === 'my_repairs' && (
        <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
          {isLoadingRepairs ? (
            <ActivityIndicator size="large" color="#0d6efd" style={{ marginTop: 40 }} />
          ) : myRepairs.length === 0 ? (
            <Text style={styles.emptyText}>ยังไม่มีรายการแจ้งซ่อม</Text>
          ) : (
            myRepairs.map((item) => (
              <View key={item.id} style={styles.repairCard}>
                {item.image_url && (
                  <Image source={{ uri: item.image_url }} style={styles.repairThumb} />
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.repairEquipment}>{item.equipment_name}</Text>
                  <Text style={styles.repairDept}>{item.department}</Text>
                  {item.description ? <Text style={styles.repairDesc}>{item.description}</Text> : null}
                  <View style={[styles.statusBadge, { backgroundColor: statusColor(item.status) }]}>
                    <Text style={styles.statusText}>{item.status}</Text>
                  </View>

                  {/* ส่วนการให้เรทติ้ง */}
                  {item.status === 'เสร็จแล้ว' && !item.rating && (
                    <View style={{ marginTop: 12, padding: 10, backgroundColor: '#f8f9fa', borderRadius: 8, borderWidth: 1, borderColor: '#e9ecef' }}>
                      <Text style={{ fontWeight: 'bold', marginBottom: 5 }}>ประเมินการซ่อม (1-5 ดาว)</Text>
                      <TextInput style={[styles.input, { height: 40, marginBottom: 5 }]} placeholder="ให้คะแนนดาว" keyboardType="numeric" value={ratingInput[item.id] || ''} onChangeText={(text) => setRatingInput({...ratingInput, [item.id]: text})} />
                      <TextInput style={[styles.input, { height: 40, marginBottom: 5 }]} placeholder="ข้อเสนอแนะเพิ่มเติม" value={feedbackInput[item.id] || ''} onChangeText={(text) => setFeedbackInput({...feedbackInput, [item.id]: text})} />
                      <TouchableOpacity style={[styles.primaryButton, { height: 40, marginTop: 0, backgroundColor: '#198754' }]} onPress={() => submitRating(item.id)}>
                        <Text style={[styles.buttonText, { fontSize: 14 }]}>ส่งแบบประเมิน</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                  {item.rating && <Text style={{ color: '#fd7e14', marginTop: 10, fontWeight: 'bold' }}>⭐ ประเมินผลแล้ว: {item.rating} ดาว</Text>}
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* แท็บ: โปรไฟล์ */}
      {userTab === 'profile' && (
        <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>จัดการข้อมูลส่วนตัว</Text>
            <Text style={{ marginBottom: 5, color: '#666' }}>เบอร์โทรศัพท์ติดต่อ</Text>
            <TextInput style={styles.input} value={editPhone} onChangeText={setEditPhone} keyboardType="numeric" maxLength={10} />
            <TouchableOpacity style={styles.primaryButton} onPress={updateProfile}>
              <Text style={styles.buttonText}>บันทึกการแก้ไข</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

// นำสไตล์เดิมของคุณมาใช้งานทั้งหมด
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0f2f5' },
  scrollContainer: { padding: 20, flexGrow: 1 },
  card: { backgroundColor: 'white', padding: 24, borderRadius: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 8, elevation: 5, marginBottom: 16 },
  sectionTitle: { fontSize: 14, fontWeight: 'bold', color: '#444', marginTop: 8, marginBottom: 8 },
  input: { height: 50, backgroundColor: '#f8f9fa', borderColor: '#e9ecef', borderWidth: 1, borderRadius: 8, marginBottom: 16, paddingHorizontal: 16, fontSize: 15 },
  pickerContainer: { height: 50, backgroundColor: '#f8f9fa', borderColor: '#e9ecef', borderWidth: 1, borderRadius: 8, marginBottom: 16, justifyContent: 'center' },
  picker: { height: 50, width: '100%' },
  primaryButton: { backgroundColor: '#0d6efd', height: 50, borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginTop: 8 },
  outlineButton: { backgroundColor: '#f8f9fa', height: 50, borderRadius: 8, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#0d6efd', marginBottom: 16 },
  buttonText: { color: 'white', fontSize: 16, fontWeight: 'bold' },
  dashboardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12, backgroundColor: 'white', borderBottomWidth: 1, borderBottomColor: '#e9ecef' },
  dashboardHello: { fontSize: 18, fontWeight: 'bold', color: '#1a1a1a' },
  dashboardSub: { fontSize: 13, color: '#666', marginTop: 2 },
  logoutText: { color: '#dc3545', fontSize: 14, fontWeight: 'bold' },
  tabRow: { flexDirection: 'row', backgroundColor: 'white', paddingHorizontal: 20, paddingBottom: 4 },
  tabButton: { flex: 1, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabButtonActive: { borderBottomColor: '#0d6efd' },
  tabText: { fontSize: 13, color: '#888' },
  tabTextActive: { color: '#0d6efd', fontWeight: 'bold' },
  imagePickerButton: { backgroundColor: '#f8f9fa', borderColor: '#0d6efd', borderWidth: 1, borderStyle: 'dashed', borderRadius: 8, height: 46, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  imagePickerText: { color: '#0d6efd', fontWeight: 'bold' },
  previewImage: { width: '100%', height: 180, borderRadius: 8, marginBottom: 16 },
  emptyText: { textAlign: 'center', color: '#888', marginTop: 40, fontSize: 15 },
  repairCard: { flexDirection: 'row', backgroundColor: 'white', borderRadius: 12, padding: 14, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 2 },
  repairThumb: { width: 64, height: 64, borderRadius: 8, marginRight: 12, backgroundColor: '#e9ecef' },
  repairEquipment: { fontSize: 16, fontWeight: 'bold', color: '#1a1a1a' },
  repairDept: { fontSize: 13, color: '#666', marginTop: 2 },
  repairDesc: { fontSize: 13, color: '#444', marginTop: 4 },
  statusBadge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, marginTop: 8 },
  statusText: { color: 'white', fontSize: 12, fontWeight: 'bold' },
});